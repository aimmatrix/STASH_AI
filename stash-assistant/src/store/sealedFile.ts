// Security run S3.4 (P2): the side files beside the database that hold a phone number, an email or a name are sealed with STORE_KEY.
// SEAL_SIDE_FILES=1 only (exactly '1'): unset, every reader and writer reads and writes plain text exactly as before (a sealed file is
// still READ, so turning the switch off later never loses a list; the next write is then plain again).
//
// What each side file holds (verified 16 Nov, security run S3.4):
//   data/waitlist.json             phone (E.164) and email of each paid-waitlist entry          -> sealed
//   data/early-access-buyers.csv   email and phone of each buyer (server/earlyAccessBuyers toCsv)  -> sealed (EARLY_ACCESS_BUYERS_FILE too)
//   data/waitlist-unreached.csv    email of each buyer the welcome did not reach                  -> sealed
//   data/category-library.json     cleaned shop wordings, a category, a label and random user ids  -> LEFT ALONE: no phone, email or name
//                                  (a wording shaped like a person's name is never shared into it: engine/categoryLibrary.ts)
//
// FORMAT. One line `stash-sealed-file/v1`, then the store's own sealed value (store/sqlite.ts storeSealer: AES-256-GCM, a fresh 12-byte
// IV, the tag) with the file's NAME bound in as authenticated data, so a sealed waitlist cannot be swapped in for the buyers list. Written
// atomically (a temp file beside it, then a rename) with mode 600.
//
// MIGRATION (once, like data/state.json -> state.json.migrated): a plain file is COPIED to `<file>.migrated` (mode 600; `.migrated.1`, `.2`
// when one is already there), then the sealed copy replaces the file in one rename. A kill at any point leaves the file either plain or
// sealed, never missing. The `.migrated` copy is still plain: the runbook (S7.1) says to delete it once the server has started cleanly.
//
// FAIL-SAFE (keep the data readable; never claim sealed when it is not): no STORE_KEY means nothing is sealed (one line says so); a sealed
// file that cannot be opened (no key, a wrong key, damaged) THROWS: the caller refuses rather than treating it as empty and overwriting it.
// No value from a file is ever logged: lines carry a file's base name and a fixed word.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { storeSealer, STORE_KEY_ENV } from './sqlite';

type Env = Record<string, string | undefined>;

/** The switch: exactly '1' seals the side files. */
export const SEAL_SIDE_FILES_ENV = 'SEAL_SIDE_FILES';
export function sealSideFilesOn(env: Env = process.env): boolean {
  return env[SEAL_SIDE_FILES_ENV] === '1';
}

/** The first line of a sealed side file. */
export const SEALED_FILE_HEAD = 'stash-sealed-file/v1\n';
/** What a plain file is kept as when it is sealed (the same suffix as state.json, store/migrate.ts). */
export const SIDE_MIGRATED_SUFFIX = '.migrated';

/** Thrown when a sealed side file cannot be opened. The message is one plain line with no value in it. */
export class SealedFileError extends Error {}

const aadOf = (file: string): string => `stash-side-file/${basename(file)}`;

/** Is this text a sealed side file? */
export function isSealedText(text: string): boolean {
  return text.startsWith(SEALED_FILE_HEAD);
}

/** The text of a side file, sealed or plain. Throws as readFileSync does (ENOENT: no file), or SealedFileError when sealed and unreadable. */
export function readSideFile(file: string, env: Env = process.env): string {
  const text = readFileSync(file, 'utf8');
  if (!isSealedText(text)) return text;
  const sealer = storeSealer(env);
  if (!sealer) throw new SealedFileError(`${basename(file)} is sealed and ${STORE_KEY_ENV} is not set, so it was not read.`);
  try {
    return sealer.open(text.slice(SEALED_FILE_HEAD.length).trim(), aadOf(file));
  } catch {
    throw new SealedFileError(`${basename(file)} is sealed and could not be opened (${STORE_KEY_ENV} is wrong, or the file is damaged).`);
  }
}

/** Writes `text` atomically (temp file, then a rename), mode 600. Throws when it cannot be written. */
function writeAtomic(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.sealtmp`;
  try {
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, file);
    try { chmodSync(file, 0o600); } catch { /* best effort */ }
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch { /* nothing to tidy */ }
    throw err;
  }
}

/**
 * Security run S5.1 (store/rekey.ts): the sealed form of `text` for `file` under the STORE_KEY in `env`, without writing it, so the rekey
 * can make every new copy before it changes anything. Null when `env` has no key.
 */
export function sealedTextFor(file: string, text: string, env: Env): string | null {
  return sealedFor(file, text, env);
}

/** The sealed form of `text` for `file`, or null when there is no key to seal with. */
function sealedFor(file: string, text: string, env: Env): string | null {
  const sealer = storeSealer(env);
  return sealer ? `${SEALED_FILE_HEAD}${sealer.seal(text, aadOf(file))}\n` : null;
}

/**
 * Writes a side file: sealed when SEAL_SIDE_FILES=1 and STORE_KEY is set; otherwise plain (atomic, mode 600). Callers keep their own plain
 * write for the switch-off path, so with the switch unset nothing about their files changes. True when it wrote the sealed form.
 */
export function writeSideFile(file: string, text: string, env: Env = process.env): boolean {
  const sealed = sealSideFilesOn(env) ? sealedFor(file, text, env) : null;
  writeAtomic(file, sealed ?? text);
  return sealed !== null;
}

/** Is a sealed write due for this file (switch on and a key to seal with)? */
export function sealsWrites(env: Env = process.env): boolean {
  return sealSideFilesOn(env) && storeSealer(env) !== null;
}

export type SealOutcome = 'sealed' | 'already' | 'missing' | 'no_key' | 'off' | 'failed';

/**
 * Seals one plain side file in place, once: the plain file is copied to `<file>.migrated` first, then the sealed copy replaces it in one
 * rename. 'already' for a sealed file, 'missing' for none, 'no_key' when STORE_KEY is not set (left plain), 'off' with the switch unset.
 * Never throws: a failure leaves the plain file where it was ('failed').
 */
export function sealSideFile(file: string, env: Env = process.env): SealOutcome {
  if (!sealSideFilesOn(env)) return 'off';
  if (!existsSync(file)) return 'missing';
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch { return 'failed'; }
  if (isSealedText(text)) {
    try { chmodSync(file, 0o600); } catch { /* best effort */ }
    return 'already';
  }
  const sealed = sealedFor(file, text, env);
  if (!sealed) return 'no_key';
  try {
    let kept = `${file}${SIDE_MIGRATED_SUFFIX}`;
    for (let n = 1; existsSync(kept); n += 1) kept = `${file}${SIDE_MIGRATED_SUFFIX}.${n}`;
    copyFileSync(file, kept);
    try { chmodSync(kept, 0o600); } catch { /* best effort */ }
    writeAtomic(file, sealed);
    return 'sealed';
  } catch {
    return 'failed';
  }
}

/**
 * Start-up (server/index.ts): seals each side file that holds personal data. With the switch unset it does nothing and says nothing.
 * One line per run with counts only (never a file's contents).
 */
export function sealSideFiles(files: readonly string[], env: Env = process.env, log?: (line: string) => void): Record<SealOutcome, number> {
  const counts: Record<SealOutcome, number> = { sealed: 0, already: 0, missing: 0, no_key: 0, off: 0, failed: 0 };
  if (!sealSideFilesOn(env)) return counts;
  for (const f of files) counts[sealSideFile(f, env)] += 1;
  if (counts.no_key > 0) log?.(`side files: ${counts.no_key} left unsealed because ${STORE_KEY_ENV} is not set`);
  if (counts.failed > 0) log?.(`side files: ${counts.failed} could not be sealed and were left as they were`);
  if (counts.sealed > 0) log?.(`side files: sealed ${counts.sealed}; the plain copies are kept as *.migrated (delete them once this start is confirmed)`);
  return counts;
}
