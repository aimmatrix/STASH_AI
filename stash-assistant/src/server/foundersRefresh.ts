// The founders list refreshes itself (owner decision of 11 Nov 2026, question 109).
//
// Founders are matched against the buyers CSV (billing/founders.ts founderList: data/early-access-buyers.csv, or EARLY_ACCESS_BUYERS_FILE).
// Until now only scripts/early-access-buyers.ts wrote that file, by hand, so on a host a new buyer was refused until someone ran it. With
// STRIPE_SECRET_KEY set, the running server now reads the buyers from Stripe itself (the same read-only reader, server/earlyAccessBuyers.ts,
// every call under the Stripe timeout): once at start and then every FOUNDERS_REFRESH_MS, and writes the CSV atomically (a temp file, then
// a rename), so the existing "re-read when the modification time changes" path in founderList picks it up within a minute.
//
// SAFE DIRECTION (a founder is never dropped by an error):
//  - a refresh that fails (a Stripe error, a time-out, an answer that cannot be read, a write that fails) changes nothing: the last good
//    list stays, and ONE line is logged (the error's name only: never Stripe's words, a key, a number or an email);
//  - a refresh that comes back EMPTY while the current file holds buyers is treated as an error too and keeps the last good list (an empty
//    answer is far more likely a wrong key or account than every buyer refunded). The by-hand script still overwrites, empty or not;
//  - it never blocks start-up or a request: the first refresh is started, not awaited, and the timer does not keep the process alive;
//  - refreshes never overlap (one still running makes the next one skip itself);
//  - no key: nothing here runs, and the file is whatever the by-hand script last wrote, as before.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { BUYERS_FILE_DEFAULT, parseBuyersCsv, type FounderEnv } from '../billing/founders';
import { errorName } from '../log';
import { readSideFile, sealsWrites, writeSideFile } from '../store/sealedFile';
import { listBuyers, toCsv, type Buyer } from './earlyAccessBuyers';
import type { Fetch } from './stripe';

/** How often the running server reads the buyers from Stripe again (about 10 minutes). */
export const FOUNDERS_REFRESH_MS = 10 * 60_000;

/** The buyers file the server reads founders from: EARLY_ACCESS_BUYERS_FILE, else data/early-access-buyers.csv. */
export function buyersFile(env: FounderEnv): string {
  return env.EARLY_ACCESS_BUYERS_FILE?.trim() || BUYERS_FILE_DEFAULT;
}

/**
 * Writes the buyers CSV atomically: the whole text goes to a temp file beside it, which is then renamed over the file, so a reader never
 * sees half a list. The file holds emails and numbers, so it is made readable by its owner only. Throws when it cannot be written.
 */
export function writeBuyersFile(file: string, csv: string, env: FounderEnv = process.env): void {
  // Security run S3.4 (SEAL_SIDE_FILES=1 with STORE_KEY set): sealed with STORE_KEY, atomically, mode 600 (store/sealedFile.ts). Unset: as before.
  if (sealsWrites(env)) { writeSideFile(file, csv, env); return; }
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, csv, { mode: 0o600 });
    renameSync(tmp, file);
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch { /* nothing to tidy */ }
    throw err;
  }
}

/** How many buyers with a usable phone or email the file holds now (0 when there is no file or it cannot be read). */
function buyersInFile(file: string): { text: string | null; count: number } {
  try {
    const text = readSideFile(file); // S3.4: sealed or plain (a plain file reads exactly as before)
    const list = parseBuyersCsv(text);
    return { text, count: Math.max(list.phones.size, list.emails.size) };
  } catch {
    return { text: null, count: 0 };
  }
}

/**
 * What one refresh did: 'written' (a new list is in the file), 'unchanged' (the same list: the file was not touched), 'kept_empty' (the
 * answer was empty while the file holds buyers: the last good list stays), 'failed' (an error: the last good list stays).
 */
export type RefreshResult = 'written' | 'unchanged' | 'kept_empty' | 'failed';

/** One refresh, start to finish. Never throws. `list` is the buyers reader (tests pass a fake: nothing in tests reaches Stripe). */
export async function refreshFounders(o: {
  key: string; file: string; fetch?: Fetch; log?: (line: string) => void;
  list?: (key: string, f: Fetch) => Promise<Buyer[]>;
}): Promise<RefreshResult> {
  try {
    const buyers = await (o.list ?? listBuyers)(o.key, o.fetch ?? fetch);
    const csv = toCsv(buyers);
    const active = buyers.filter((b) => !b.refunded).length;
    const have = buyersInFile(o.file);
    if (have.text === csv) return 'unchanged';
    if (active === 0 && have.count > 0) {
      o.log?.('founders list refresh: Stripe answered with no buyers, so the last good list is kept');
      return 'kept_empty';
    }
    // Phone-only admission: email-only or malformed rows are effectively empty.
    // Keep existing founders when a partial/misconfigured snapshot loses every usable phone.
    if (have.text && parseBuyersCsv(have.text).phones.size > 0 && parseBuyersCsv(csv).phones.size === 0) {
      o.log?.('founders list refresh: Stripe answered with no usable phones, so the last good list is kept');
      return 'kept_empty';
    }
    writeBuyersFile(o.file, csv);
    o.log?.(`founders list refreshed from Stripe: ${active} buyer(s)`);
    return 'written';
  } catch (err) {
    o.log?.(`founders list refresh failed, the last good list is kept (${errorName(err)})`);
    return 'failed';
  }
}

export interface FoundersRefresher {
  /** One refresh now. Resolves to null (and does nothing) when one is already running. */
  refresh(): Promise<RefreshResult | null>;
  /** Stops the timer and resolves once a refresh in flight has finished. */
  stop(): Promise<void>;
  /** Milliseconds between refreshes. */
  readonly intervalMs: number;
}

/**
 * Starts the refresher: one refresh at once (not awaited), then one every `intervalMs` (FOUNDERS_REFRESH_MS). Null with no
 * STRIPE_SECRET_KEY: nothing runs and the file is the by-hand script's, as before.
 */
export function startFoundersRefresh(o: {
  env: FounderEnv; fetch?: Fetch; log?: (line: string) => void; intervalMs?: number;
  list?: (key: string, f: Fetch) => Promise<Buyer[]>;
}): FoundersRefresher | null {
  const key = o.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  const file = buyersFile(o.env);
  const intervalMs = o.intervalMs ?? FOUNDERS_REFRESH_MS;
  // The same line twice in a row is written once: a Stripe outage that lasts a day is one line, not one every ten minutes.
  let lastLine = '';
  const log = (line: string): void => {
    if (line === lastLine) return;
    lastLine = line;
    o.log?.(line);
  };
  let running: Promise<RefreshResult> | null = null;
  const refresh = (): Promise<RefreshResult | null> => {
    if (running) return Promise.resolve(null);
    const run = refreshFounders({ key, file, fetch: o.fetch, log, list: o.list });
    running = run;
    const clear = () => { if (running === run) running = null; };
    run.then(clear, clear);
    return run;
  };
  const timer = setInterval(() => { void refresh(); }, intervalMs);
  timer.unref?.();
  void refresh();
  return {
    refresh,
    async stop() {
      clearInterval(timer);
      if (running) await running.catch(() => {});
    },
    intervalMs,
  };
}
