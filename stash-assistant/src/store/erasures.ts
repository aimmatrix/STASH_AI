// Production readiness (23 Nov 2026, review R6-5): a restored backup must not bring back people who asked to be deleted.
//
// The list: data/erasures.log, beside the database and never inside it, so restoring a database file leaves it as it is. Append-only,
// one line per event:
//   erased  <id key>  <time>   a record was removed (store/sqlite.ts remove: "delete my data", a lapsed record, a fresh start)
//   revived <id key>  <time>   a record with that same id was saved again later (the demo's Welcome replay re-uses an id on purpose)
// `id key` is the row key the database itself uses: a keyed hash of the user id made with STORE_KEY (store/sqlite.ts mac('id')), never the
// id, a number, a name or any content. With STORE_KEY set each line is sealed with it (AES-256-GCM, store/sqlite.ts), like every record.
//
// At start (store/sqlite.ts, before anything else can read a record, so before the scheduler), every loaded record whose id key's LAST
// event is "erased" is removed again, with its price-book keys. Someone who deleted and later signed up again has a new random user id
// (brain/identity.ts newUserId), so their new record never matches; a deliberate re-use of an id is marked "revived" when it is saved.
// This is decided by the order of events in the list, not by comparing clocks: on the demo a record's own times come from the virtual
// clock, which can be far from the wall clock.
//
// LIMITS: (1) the id keys depend on STORE_KEY: lines made under another key (before a rekey) cannot be opened and are skipped with one
// line; they are read again if that older key is ever used to open an older backup. (2) The file is on the volume: the off-box copy
// (store/offsite.ts) uploads it with each backup, and the runbook says to put it back beside a database restored onto a new volume.
// FAIL-SAFE: a line that cannot be read is skipped (never a reason to stop the start); a write that fails is reported to the caller,
// which still removes the record.
import { appendFileSync, chmodSync, existsSync, fsyncSync, mkdirSync, openSync, closeSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const ERASURES_FILE = 'erasures.log';
const AAD = 'stash-store/erasure/v1';

export interface LineSealer {
  seal(text: string, aad: string): string;
  open(stored: string, aad: string): string;
}

export interface ErasureList {
  /** The last event for this id key, if any. */
  last(idKey: string): 'erased' | 'revived' | undefined;
  /** Appends an "erased" line. Throws when it cannot be written. */
  erased(idKey: string, at: Date): void;
  /** Appends a "revived" line, only when the last event for this key was "erased". Never throws. */
  revive(idKey: string, at: Date): void;
  /** Lines that could not be read (another key, or damaged). */
  readonly unreadable: number;
  readonly file: string;
}

export function openErasureList(file: string, sealer: LineSealer): ErasureList {
  const state = new Map<string, 'erased' | 'revived'>();
  let unreadable = 0;
  if (existsSync(file)) {
    for (const raw of readFileSync(file, 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      try {
        const e = JSON.parse(sealer.open(line, AAD)) as { e?: unknown; r?: unknown };
        if (typeof e.e === 'string') state.set(e.e, 'erased');
        else if (typeof e.r === 'string') state.set(e.r, 'revived');
        else unreadable += 1;
      } catch {
        unreadable += 1;
      }
    }
  }
  const append = (entry: Record<string, string>): void => {
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${sealer.seal(JSON.stringify(entry), AAD)}\n`, { mode: 0o600 });
    try { chmodSync(file, 0o600); } catch { /* best effort */ }
    // The line must survive a power cut as the delete itself does (synchronous=FULL).
    const fd = openSync(file, 'r');
    try { fsyncSync(fd); } finally { closeSync(fd); }
  };
  return {
    file,
    get unreadable() { return unreadable; },
    last: (idKey) => state.get(idKey),
    erased(idKey, at) {
      append({ e: idKey, at: at.toISOString() });
      state.set(idKey, 'erased');
    },
    revive(idKey, at) {
      if (state.get(idKey) !== 'erased') return;
      try {
        append({ r: idKey, at: at.toISOString() });
        state.set(idKey, 'revived');
      } catch { /* the record is saved either way; the next save tries again */ }
    },
  };
}
