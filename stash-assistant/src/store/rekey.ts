// Security run S5.1: changing the keys (`npm run rekey -- <db>`, scripts/rekey.ts). The server must be stopped: the rekey takes the store's
// own lock (<db>.lock), so a running server makes it refuse.
//
// Keys: the old ones from STORE_KEY / BANK_TOKEN_KEY / ANALYTICS_KEY, the new ones from STORE_KEY_NEXT / BANK_TOKEN_KEY_NEXT /
// ANALYTICS_KEY_NEXT (any one or more). In order:
//   1. a backup with the existing backup code (store/backup.ts, VACUUM INTO). If it cannot be made, nothing else happens.
//   2. every record is read and checked with the OLD keys (a record that cannot be read stops the rekey before anything changes), and each
//      sealed side file (S3.4) is opened with the old STORE_KEY and its new copy written beside it (<file>.rekey-tmp).
//   3. ONE transaction: every row re-sealed, and every value the bank vault sealed inside it (each bank's credential, the sealed payee
//      offer, wherever it sits) opened with the old BANK_TOKEN_KEY and sealed with the new; the keyed hashes remade; the meta and the key
//      check re-sealed; the price book's contributor hashes remade; the analytics user keys remade when the analytics key changes.
//      Before COMMIT every row is read back with the NEW keys and compared. Any failure rolls the whole transaction back: the file is
//      untouched and still opens with the old keys (a kill -9 mid-way is the same: SQLite never applies half a transaction).
//   4. after COMMIT: the side files' new copies replace them (one rename each), the file is rebuilt (VACUUM) so no page keeps an old-key
//      copy, and the result is opened with the new keys through the store itself and counted.
// Output is counts only: never a key, a value, a name or a number.
//
// VERIFIED (S5.1 "verify first"): the user-id and phone hashes DO depend on STORE_KEY (store/sqlite.ts: the index key is an HMAC of
// STORE_KEY), and so do the price book's contributor hashes; they are remade. The analytics user keys depend on ANALYTICS_KEY when it is
// set, and are DERIVED FROM STORE_KEY when it is not: then changing STORE_KEY changes them too. In both cases the rekey remakes each
// event's user key for every person still in the store (so their old and new events still join); an event of someone no longer here
// keeps its old key (it no longer joins to anything, as before). Once-only event keys cannot be remade (the value they were made from is
// not kept): an action already counted once may be counted once more after a rekey that changes the analytics key. Said in the output.
//
// FAIL-SAFE: when unsure, change nothing. The old keys must open everything first; the new keys must open everything before COMMIT.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createVault, KEY_ENV, looksVaultSealed, readKey, type Vault } from '../bank/vault';
import { ANALYTICS_KEY_ENV, analyticsKeyFrom, pseudonym } from '../analytics';
import { contributorHashOf } from '../prices/book';
import type { UserState } from '../types';
import { backupDatabase } from './backup';
import { isSealedText, readSideFile, sealedTextFor } from './sealedFile';
import {
  createSqliteStore, loadSqlite, priceContributorInput, SCHEMA_VERSION, STORE_KEY_ENV, StoreError, storeSealerFor, takeStoreLock, userRowAad,
  type Sealer,
} from './sqlite';
import { normalisePhone } from './store';

type Env = Record<string, string | undefined>;

export const STORE_KEY_NEXT_ENV = 'STORE_KEY_NEXT';
export const BANK_TOKEN_KEY_NEXT_ENV = 'BANK_TOKEN_KEY_NEXT';
export const ANALYTICS_KEY_NEXT_ENV = 'ANALYTICS_KEY_NEXT';
/** The new copy of a sealed side file, written beside it before the database changes and renamed over it after. */
export const SIDE_REKEY_SUFFIX = '.rekey-tmp';

/** Anything that stops the rekey. The message is one plain line with no value in it, safe to print. */
export class RekeyError extends Error {}

export interface RekeyOptions {
  file: string;
  /** Holds the old and the new keys (see the top of this file). */
  env: Env;
  /**
   * Where the backup goes. Must not exist. Default (production readiness, R6-4): `backups/<file name>.pre-rekey-<time>` beside the database,
   * so the daily prune deletes it after BACKUP_KEEP_DAYS like any other backup (it used to sit beside the database for ever).
   */
  backupTo?: string;
  /** The side files beside the database (S3.4): each that is sealed is re-sealed. */
  sideFiles?: readonly string[];
  /** The clock for the backup's name. */
  now?: () => Date;
  /** TESTS ONLY: throw inside the transaction once this many rows are rewritten (what a kill mid-way leaves). */
  failAfterRows?: number;
}

export interface RekeyResult {
  backup: string;
  users: number;
  /** Values the bank vault sealed (credentials, sealed payee offers), re-sealed with the new BANK_TOKEN_KEY. */
  bankSealed: number;
  /** Vault-shaped values that did not open with the old BANK_TOKEN_KEY (already unreadable to the server): left as they were. */
  bankUnreadable: number;
  priceContributors: number;
  /** Contributor hashes of people no longer in the store: kept as they were (they match nobody either way). */
  priceContributorsKept: number;
  eventsRemapped: number;
  /** Events of people no longer in the store: their user key is kept (it joins to nothing new). */
  eventsKept: number;
  analyticsKeyChanged: boolean;
  storeKeyChanged: boolean;
  bankKeyChanged: boolean;
  sideFilesResealed: number;
  /** Base names of side files whose new copy could not be put in place (still sealed with the old STORE_KEY; the new copy is beside it). */
  sideFilesLeft: string[];
  /** False when the rebuild that clears old pages could not finish (the data is rekeyed; run the rekey's VACUUM again later). */
  vacuumed: boolean;
}

interface Keys {
  oldEnv: Env;
  newEnv: Env;
  storeChanged: boolean;
  bankChanged: boolean;
  analyticsChanged: boolean;
  oldVault: Vault | null;
  newVault: Vault | null;
}

/** Reads and checks the keys. Nothing is opened or changed here. */
export function rekeyKeys(env: Env): Keys {
  const oldStore = env[STORE_KEY_ENV]?.trim();
  if (!readKey(oldStore)) throw new RekeyError(`${STORE_KEY_ENV} is not set or is not 32 bytes, so nothing was changed. The rekey needs the key the database is sealed with now.`);
  const nextStore = env[STORE_KEY_NEXT_ENV]?.trim();
  const nextBank = env[BANK_TOKEN_KEY_NEXT_ENV]?.trim();
  const nextAnalytics = env[ANALYTICS_KEY_NEXT_ENV]?.trim();
  if (!nextStore && !nextBank && !nextAnalytics) {
    throw new RekeyError(`None of ${STORE_KEY_NEXT_ENV}, ${BANK_TOKEN_KEY_NEXT_ENV} or ${ANALYTICS_KEY_NEXT_ENV} is set, so there is nothing to change.`);
  }
  if (nextStore && !readKey(nextStore)) throw new RekeyError(`${STORE_KEY_NEXT_ENV} is not 32 bytes (64 hex characters or base64), so nothing was changed.`);
  if (nextStore && readKey(nextStore)!.equals(readKey(oldStore)!)) throw new RekeyError(`${STORE_KEY_NEXT_ENV} is the same key as ${STORE_KEY_ENV}, so nothing was changed.`);
  const oldBank = env[KEY_ENV]?.trim();
  if (nextBank) {
    if (!readKey(nextBank)) throw new RekeyError(`${BANK_TOKEN_KEY_NEXT_ENV} is not 32 bytes (64 hex characters or base64), so nothing was changed.`);
    if (!readKey(oldBank)) throw new RekeyError(`${KEY_ENV} is not set or is not 32 bytes, so the bank credentials could not be opened and nothing was changed.`);
    if (readKey(nextBank)!.equals(readKey(oldBank)!)) throw new RekeyError(`${BANK_TOKEN_KEY_NEXT_ENV} is the same key as ${KEY_ENV}, so nothing was changed.`);
  }
  if (nextAnalytics && !analyticsKeyFrom(nextAnalytics)) throw new RekeyError(`${ANALYTICS_KEY_NEXT_ENV} is too short to use, so nothing was changed.`);
  // Never SIMULATOR or a test flag here: a rekey only ever reads and writes sealed values.
  const oldEnv: Env = { [STORE_KEY_ENV]: oldStore, [ANALYTICS_KEY_ENV]: env[ANALYTICS_KEY_ENV] };
  const newEnv: Env = { [STORE_KEY_ENV]: nextStore || oldStore, [ANALYTICS_KEY_ENV]: nextAnalytics || env[ANALYTICS_KEY_ENV] };
  const oldA = storeSealerFor(oldEnv).analyticsKey;
  const newA = storeSealerFor(newEnv).analyticsKey;
  return {
    oldEnv, newEnv,
    storeChanged: !!nextStore,
    bankChanged: !!nextBank,
    analyticsChanged: !oldA.equals(newA),
    oldVault: nextBank ? createVault({ [KEY_ENV]: oldBank }) : null,
    newVault: nextBank ? createVault({ [KEY_ENV]: nextBank }) : null,
  };
}

/** Every vault-sealed value inside a record, opened with the old key and sealed with the new (bound to the same user, as before). */
function resealVault(value: unknown, userId: string, oldVault: Vault, newVault: Vault, n: { done: number; unreadable: number }): unknown {
  if (typeof value === 'string') {
    if (!looksVaultSealed(value)) return value;
    let secret: string;
    try { secret = oldVault.open(value, userId); } catch { n.unreadable += 1; return value; }
    n.done += 1;
    return newVault.seal(secret, userId);
  }
  if (Array.isArray(value)) return value.map((v) => resealVault(v, userId, oldVault, newVault, n));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = resealVault(v, userId, oldVault, newVault, n);
    return out;
  }
  return value;
}

/** Does any string inside still open with the old vault key? (The check before COMMIT.) */
function opensWithOld(value: unknown, userId: string, oldVault: Vault): boolean {
  if (typeof value === 'string') {
    if (!looksVaultSealed(value)) return false;
    try { oldVault.open(value, userId); return true; } catch { return false; }
  }
  if (Array.isArray(value)) return value.some((v) => opensWithOld(v, userId, oldVault));
  if (value && typeof value === 'object') return Object.values(value).some((v) => opensWithOld(v, userId, oldVault));
  return false;
}

const stamp = (d: Date): string => d.toISOString().replace(/[:.]/g, '-');

/** The rekey. Throws RekeyError (or StoreError) with one plain line; on any throw before COMMIT the database is exactly as it was. */
export function rekeyDatabase(o: RekeyOptions): RekeyResult {
  const keys = rekeyKeys(o.env);
  const oldS = storeSealerFor(keys.oldEnv);
  const newS = storeSealerFor(keys.newEnv);
  if (!existsSync(o.file)) throw new RekeyError('There is no database at that path, so nothing was changed.');

  let release: () => void;
  try {
    release = takeStoreLock(o.file);
  } catch (e) {
    throw new RekeyError(`${e instanceof StoreError ? e.message : 'The database lock could not be taken.'} Stop the server first, then run the rekey again.`);
  }
  const temps: string[] = [];
  let db: DatabaseSync | undefined;
  try {
    // 1. The backup, with the existing backup code. No backup, no rekey.
    const backup = o.backupTo ?? join(dirname(o.file), 'backups', `${basename(o.file)}.pre-rekey-${stamp((o.now ?? (() => new Date()))())}`);
    try {
      mkdirSync(dirname(backup), { recursive: true });
      backupDatabase(o.file, backup);
    } catch {
      throw new RekeyError('The backup could not be made, so the rekey did not run and nothing was changed.');
    }

    const { DatabaseSync: Db } = loadSqlite();
    db = new Db(o.file);
    const d = db;
    d.exec('PRAGMA busy_timeout = 5000');
    d.exec('PRAGMA synchronous = FULL');
    d.exec('PRAGMA secure_delete = ON');
    const version = (d.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version !== SCHEMA_VERSION) throw new RekeyError('This database is from another version of Stash. Start this version of the server on it once, stop it, then run the rekey.');
    const check = d.prepare('PRAGMA quick_check').all() as { quick_check: string }[];
    if (check.length !== 1 || check[0].quick_check !== 'ok') throw new RekeyError('The database failed its integrity check, so nothing was changed. Restore a backup first.');
    const kv = (k: string): string | undefined => (d.prepare('SELECT v FROM kv WHERE k = ?').get(k) as { v: string } | undefined)?.v;

    // 2. Everything opens with the old keys, or nothing changes.
    const kc = kv('keycheck');
    let kcOk = false;
    try { kcOk = kc !== undefined && oldS.open(kc, 'stash-store/keycheck') === 'ok'; } catch { kcOk = false; }
    if (!kcOk) throw new RekeyError(`The database does not open with ${STORE_KEY_ENV}, so nothing was changed.`);
    const rows = d.prepare('SELECT seq, id_key, body FROM users ORDER BY seq').all() as { seq: number; id_key: string; body: string }[];
    const people: { seq: number; userId: string; phone: string; json: string }[] = [];
    for (const row of rows) {
      let state: UserState;
      let json: string;
      try {
        json = oldS.open(row.body, userRowAad(row.id_key));
        state = JSON.parse(json) as UserState;
      } catch {
        throw new RekeyError(`Saved record ${row.seq} does not open with ${STORE_KEY_ENV}, so nothing was changed.`);
      }
      if (!state?.profile || typeof state.profile.userId !== 'string' || oldS.mac('id', state.profile.userId) !== row.id_key) {
        throw new RekeyError(`Saved record ${row.seq} does not match its key (start the server on this database once, stop it, then run the rekey), so nothing was changed.`);
      }
      people.push({ seq: row.seq, userId: state.profile.userId, phone: normalisePhone(String(state.profile.phone ?? '')), json });
    }
    const rawMeta = kv('meta');
    let metaText: string | undefined;
    if (rawMeta !== undefined) {
      try { metaText = oldS.open(rawMeta, 'stash-store/meta'); } catch { throw new RekeyError(`The saved meta does not open with ${STORE_KEY_ENV}, so nothing was changed.`); }
    }

    // The side files' new copies, made before the database changes (a side file that does not open stops everything here).
    const sides: { file: string; tmp: string }[] = [];
    if (keys.storeChanged) {
      for (const f of o.sideFiles ?? []) {
        if (!existsSync(f)) continue;
        let raw: string;
        try { raw = readFileSync(f, 'utf8'); } catch { throw new RekeyError(`The side file ${basename(f)} could not be read, so nothing was changed.`); }
        if (!isSealedText(raw)) continue; // a plain side file holds nothing sealed: nothing to do
        let text: string;
        try {
          text = readSideFile(f, keys.oldEnv);
        } catch {
          throw new RekeyError(`The side file ${basename(f)} could not be opened with ${STORE_KEY_ENV}, so nothing was changed.`);
        }
        const sealed = sealedTextFor(f, text, keys.newEnv);
        if (!sealed) throw new RekeyError(`The side file ${basename(f)} could not be sealed with ${STORE_KEY_NEXT_ENV}, so nothing was changed.`);
        const tmp = `${f}${SIDE_REKEY_SUFFIX}`;
        writeFileSync(tmp, sealed, { mode: 0o600 });
        temps.push(tmp);
        sides.push({ file: f, tmp });
      }
    }

    // 3. One transaction.
    const result: Omit<RekeyResult, 'sideFilesResealed' | 'sideFilesLeft' | 'vacuumed'> = {
      backup, users: people.length, bankSealed: 0, bankUnreadable: 0, priceContributors: 0, priceContributorsKept: 0, eventsRemapped: 0, eventsKept: 0,
      analyticsKeyChanged: keys.analyticsChanged, storeKeyChanged: keys.storeChanged, bankKeyChanged: keys.bankChanged,
    };
    const expected = new Map<number, { idKey: string; json: string; userId: string }>();
    d.exec('BEGIN IMMEDIATE');
    try {
      const upd = d.prepare('UPDATE users SET id_key = ?, phone_hash = ?, body = ? WHERE seq = ?');
      let done = 0;
      for (const p of people) {
        let json = p.json;
        if (keys.oldVault && keys.newVault) {
          const n = { done: 0, unreadable: 0 };
          const next = resealVault(JSON.parse(p.json), p.userId, keys.oldVault, keys.newVault, n);
          result.bankSealed += n.done;
          result.bankUnreadable += n.unreadable;
          if (n.done > 0) json = JSON.stringify(next);
        }
        const idKey = newS.mac('id', p.userId);
        upd.run(idKey, newS.mac('phone', p.phone), newS.seal(json, userRowAad(idKey)), p.seq);
        expected.set(p.seq, { idKey, json, userId: p.userId });
        done += 1;
        if (o.failAfterRows !== undefined && done >= o.failAfterRows) throw new Error('stopped mid-way (test)');
      }
      if (metaText !== undefined) d.prepare("UPDATE kv SET v = ? WHERE k = 'meta'").run(newS.seal(metaText, 'stash-store/meta'));
      d.prepare("UPDATE kv SET v = ? WHERE k = 'keycheck'").run(newS.seal('ok', 'stash-store/keycheck'));

      if (keys.storeChanged) {
        const counts = remakePriceContributors(d, oldS, newS, people.map((p) => p.userId));
        result.priceContributors = counts.remade;
        result.priceContributorsKept = counts.kept;
      }
      if (keys.analyticsChanged) {
        const move = d.prepare('UPDATE events SET user_key = ? WHERE user_key = ?');
        for (const p of people) result.eventsRemapped += Number(move.run(pseudonym(newS.analyticsKey, p.userId), pseudonym(oldS.analyticsKey, p.userId)).changes);
        const mine = new Set(people.map((p) => pseudonym(newS.analyticsKey, p.userId)));
        const all = d.prepare('SELECT user_key FROM events').all() as { user_key: string }[];
        result.eventsKept = all.filter((r) => !mine.has(r.user_key)).length;
      }

      // Before COMMIT: every row opens with the NEW keys and is what was meant; nothing opens with the old ones.
      const back = d.prepare('SELECT seq, id_key, body FROM users ORDER BY seq').all() as { seq: number; id_key: string; body: string }[];
      if (back.length !== people.length) throw new RekeyError('The rekeyed rows did not count out, so nothing was changed.');
      for (const row of back) {
        const want = expected.get(row.seq);
        let got: string | undefined;
        try { got = newS.open(row.body, userRowAad(row.id_key)); } catch { got = undefined; }
        if (!want || got !== want.json || row.id_key !== want.idKey) throw new RekeyError('A rekeyed row did not read back with the new keys, so nothing was changed.');
        if (keys.oldVault && opensWithOld(JSON.parse(got), want.userId, keys.oldVault)) throw new RekeyError('A bank credential still opened with the old key, so nothing was changed.');
        if (keys.storeChanged) {
          let old = true;
          try { oldS.open(row.body, userRowAad(row.id_key)); } catch { old = false; }
          if (old) throw new RekeyError('A rekeyed row still opened with the old key, so nothing was changed.');
        }
      }
      d.exec('COMMIT');
    } catch (e) {
      try { d.exec('ROLLBACK'); } catch { /* the first failure is the one that matters */ }
      throw e instanceof RekeyError || e instanceof StoreError ? e : new RekeyError('The rekey stopped part-way and was rolled back, so nothing was changed.');
    }

    // 4. After COMMIT: the side files, then the rebuild, then the store itself opens it with the new keys.
    // Committed: the new copies are now the only ones that open with the new key, so they are never removed from here on.
    temps.length = 0;
    const sideFilesLeft: string[] = [];
    let sideFilesResealed = 0;
    for (const s of sides) {
      try { renameSync(s.tmp, s.file); sideFilesResealed += 1; } catch { sideFilesLeft.push(basename(s.file)); }
    }
    let vacuumed = true;
    try {
      d.exec('VACUUM');
      // Audit 16 Nov: a checkpoint that another connection holds up (a backup or a report reading the file: neither takes the store's lock)
      // does not throw, it answers busy, and the main file still holds every old-key page. Then this is not "cleared" (FAIL-SAFE: say so).
      const cp = d.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as { busy?: number } | undefined;
      if (!cp || cp.busy !== 0) vacuumed = false;
    } catch {
      vacuumed = false;
    }
    d.close();
    db = undefined;
    const store = createSqliteStore({ file: o.file, env: keys.newEnv, autoPrune: false });
    try {
      if (store.list().length !== people.length) throw new RekeyError('The rekeyed database did not count out when opened with the new keys. Restore the backup with the old keys.');
    } finally {
      store.close();
    }
    return { ...result, sideFilesResealed, sideFilesLeft, vacuumed };
  } finally {
    try { db?.close(); } catch { /* closed */ }
    // Copies made for a rekey that did not finish are removed (the side files themselves were never touched).
    for (const t of temps) { try { rmSync(t, { force: true }); } catch { /* best effort */ } }
    release();
  }
}

/**
 * The price book's contributor hashes ('r.<hash>', 'r.<hash>.<minor>.<scheme>', 't.<hash>') are keyed with STORE_KEY: each is matched to
 * its person by trying every person still in the store with the old key, and remade with the new key (its kind and any loyalty price
 * stay). A hash that matches no one here is kept as it is: it already matches nobody, and a rekey deletes nothing.
 */
function remakePriceContributors(d: DatabaseSync, oldS: Sealer, newS: Sealer, ids: string[]): { remade: number; kept: number } {
  const rows = d.prepare('SELECT country, shop_key, item_key, seen_day, price_minor, contributors FROM price_book').all() as {
    country: string; shop_key: string; item_key: string; seen_day: string; price_minor: number; contributors: string;
  }[];
  const put = d.prepare('UPDATE price_book SET contributors = ? WHERE country = ? AND shop_key = ? AND item_key = ? AND seen_day = ? AND price_minor = ?');
  let remade = 0;
  let kept = 0;
  for (const r of rows) {
    let list: unknown;
    try { list = JSON.parse(r.contributors); } catch { list = null; }
    if (!Array.isArray(list)) continue;
    const next = list.map((c) => {
      if (typeof c !== 'string' || !/^[rt]\./.test(c)) return c;
      const hash = contributorHashOf(c);
      const owner = ids.find((id) => oldS.mac('price', priceContributorInput(id, r.country, r.shop_key, r.item_key)) === hash);
      if (owner === undefined) { kept += 1; return c; }
      remade += 1;
      return `${c.slice(0, 2)}${newS.mac('price', priceContributorInput(owner, r.country, r.shop_key, r.item_key))}${c.slice(2 + hash.length)}`;
    });
    put.run(JSON.stringify(next), r.country, r.shop_key, r.item_key, r.seen_day, r.price_minor);
  }
  return { remade, kept };
}
