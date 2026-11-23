// Hardening round 6 X item 7 (review UX-11): an iPhone sends a receipt photo as HEIC, which no model reads. It is turned into a PNG here,
// in memory, before the vision read; nothing is written anywhere. The decoder is libheif-js (libheif built to WebAssembly: no native
// build step), loaded the first time a HEIC arrives. The PNG is made with node:zlib, so no image encoder is added.
//
// Production readiness R5-5: the decode itself runs in a worker thread (media/heicWorker.ts), one picture at a time, with a time and
// memory limit, so the event loop never waits on it.
//
// FAIL-SAFE: anything odd (not HEIC, a broken file, a picture past MAX_PIXELS, a decode error) is null, and the caller refuses the photo
// with its usual "send a screenshot" line. The picture is scaled down to MAX_SIDE on its long side (a receipt needs no more), and again
// until the PNG fits under the byte cap.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { HEIC_WORKER_MARK, type HeicJob } from './heicWorker';

export { encodePng } from './heicWorker';

/** The longest side the PNG is sent at. */
export const HEIC_MAX_SIDE = 2000;
/**
 * A HEIC wider x taller than this is not decoded (a small file can claim a huge picture). Production readiness R5-5: 25 million (was 50):
 * a 24 MP iPhone photo still converts; a 48 MP one or a panorama is refused with the usual "send a screenshot" line. A receipt needs far
 * less, and the picture is scaled to HEIC_MAX_SIDE anyway.
 */
export const HEIC_MAX_PIXELS = 25_000_000;
/** R5-5: one decode gets this long in its worker before the worker is stopped (and the picture refused). */
export const HEIC_TIMEOUT_MS = 8_000;
/**
 * R5-5: the worker's JavaScript heap limit, in MB. The decoded picture itself lives in WebAssembly and ArrayBuffer memory, which this
 * does not cap: HEIC_MAX_PIXELS bounds that (25 MP is about 100 MB of RGBA), and only one picture is ever decoded at a time.
 */
export const HEIC_WORKER_HEAP_MB = 256;

/** The HEIF brands an iPhone (and other cameras) write: 'ftyp' at byte 4, the brand at byte 8. */
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

/** Do the first bytes say HEIC / HEIF? (12 bytes are enough.) */
export function isHeic(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  return ascii(4, 8) === 'ftyp' && HEIC_BRANDS.has(ascii(8, 12));
}

/**
 * R5-5: the worker's file. Compiled (dist/media/heicWorker.js beside this file's heic.js) it is the .js; from source (tsx, vitest) the
 * .ts next to this one, which Node runs itself (the file holds only erasable types and node: imports).
 */
export function heicWorkerUrl(): URL {
  const js = new URL('./heicWorker.js', import.meta.url);
  return existsSync(fileURLToPath(js)) ? js : new URL('./heicWorker.ts', import.meta.url);
}

/** R5-5: decodes run one at a time, in arrival order (several photos never decode at once). */
let queue: Promise<unknown> = Promise.resolve();

/** A HEIC picture as PNG bytes, or null (see FAIL-SAFE above). Only the first picture in the file is read. Never throws. */
export function heicToPng(bytes: Uint8Array, o: { maxBytes: number; maxSide?: number }): Promise<Uint8Array | null> {
  if (!isHeic(bytes)) return Promise.resolve(null);
  const job: HeicJob = { bytes: bytes.slice(), maxBytes: o.maxBytes, maxSide: o.maxSide ?? HEIC_MAX_SIDE, maxPixels: HEIC_MAX_PIXELS };
  const run = queue.then(() => inWorker(job, HEIC_TIMEOUT_MS));
  queue = run.catch(() => null);
  return run;
}

/** One job in a fresh worker (its memory goes when it ends), stopped at `timeoutMs`. Null on any error, a crash or the time limit. */
export function inWorker(job: HeicJob, timeoutMs: number): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    let done = false;
    let worker: Worker;
    try {
      worker = new Worker(heicWorkerUrl(), { workerData: HEIC_WORKER_MARK, resourceLimits: { maxOldGenerationSizeMb: HEIC_WORKER_HEAP_MB } });
    } catch {
      resolve(null);
      return;
    }
    const finish = (out: Uint8Array | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(out);
      void worker.terminate().catch(() => {});
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    worker.once('message', (m: unknown) => finish(m instanceof Uint8Array ? m : null));
    worker.once('error', () => finish(null));
    worker.once('exit', () => finish(null));
    worker.postMessage(job, [job.bytes.buffer as ArrayBuffer]);
  });
}
