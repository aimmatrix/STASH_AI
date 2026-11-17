// Photos in (task 9.4): fetch the pictures a person sent, safely, into memory. Behind MEDIA_ENABLED (the routes only call this when
// the flag is '1'). No log here (the server logs what was refused, by reason word only); no state.
//
// Rules, each enforced in code below:
//  - https only, and the host must be on the provider's allow-list (MEDIA_HOSTS). A redirect is followed only to another https host
//    on the same list, at most MAX_REDIRECTS times; a redirect anywhere else is refused (fetch runs with redirect: 'manual').
//  - The provider's own credentials (Twilio basic auth) go only to the provider's own API host, never to a redirect target.
//  - At most MAX_IMAGES per message; at most MAX_IMAGE_BYTES each, counted WHILE the body streams (a stream that passes the cap is
//    cancelled at once, whatever Content-Length said); MEDIA_FETCH_TIMEOUT_MS for the whole message.
//  - JPEG, PNG and WebP only, decided by the file's first bytes (its magic number), not by any header. A type a header names that is
//    plainly something else (video, audio, PDF) is refused before anything is downloaded. Hardening round 6 X item 7: a HEIC (an
//    iPhone photo, told by its bytes too) is downloaded under the same cap and turned into a PNG in memory (heic.ts); one that cannot
//    be is refused as 'type'.
//  - The bytes stay in memory (a Uint8Array handed to the caller). Nothing here writes them anywhere.
// FAIL-SAFE: anything unsure is refused; a refused picture is never read and never sent to a model.
import type { InboundMedia, VisionImage } from '../types';
import type { VisionType } from './vision';
import { heicToPng, isHeic } from './heic';

export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MEDIA_FETCH_TIMEOUT_MS = 10_000;
export const MAX_REDIRECTS = 3;

export type MediaProvider = 'twilio' | 'loopmessage';

/**
 * Where each provider's media may be fetched from. An entry starting with '.' matches that domain's subdomains (not the bare domain).
 * Twilio: the media URL is on api.twilio.com and answers with a redirect to its media store. NOT VERIFIED against a live message:
 * the redirect host is taken from Twilio's docs and past behaviour (media.twiliocdn.com / mms.twiliocdn.com). If the live check sees
 * another host, every Twilio photo is refused (the safe direction) until that host is added here.
 * LoopMessage: NOT VERIFIED. Its docs (read 9 Nov 2026) do not name the attachment host; LoopMessage's own domain is assumed.
 */
export const MEDIA_HOSTS: Record<MediaProvider, readonly string[]> = {
  twilio: ['api.twilio.com', 'media.twiliocdn.com', 'mms.twiliocdn.com'],
  // 16 Nov 2026 (live check): LoopMessage's attachment links are on Firebase Storage. The links only ever come from a LoopMessage webhook
  // that passed its secret check, and no credential is sent with the fetch.
  loopmessage: ['.loopmessage.com', 'firebasestorage.googleapis.com'],
};

/** The host that may receive the provider's credentials (no other host ever gets them). */
const AUTH_HOST: Partial<Record<MediaProvider, string>> = { twilio: 'api.twilio.com' };

/** Why one picture was not read. Plain words, safe for a log. */
export type MediaRefusal =
  | 'too_many'   // past MAX_IMAGES
  | 'not_https'  // http, data:, file: or a URL that does not parse
  | 'host'       // not on the provider's allow-list
  | 'redirect'   // a redirect to a host off the list, to http, with no Location, or too many
  | 'too_big'    // past MAX_IMAGE_BYTES (by Content-Length or while streaming)
  | 'type'       // not JPEG, PNG, WebP or a HEIC that converts (video, voice note, PDF, anything else)
  | 'timeout'    // MEDIA_FETCH_TIMEOUT_MS passed
  | 'failed';    // the provider said no (non-2xx), an empty body, or a network error

export interface MediaFetchResult {
  /** The pictures read, in the order sent, bytes in memory, contentType from the bytes. */
  images: VisionImage[];
  /** One entry per picture not read, by its position in the message. */
  refused: { index: number; why: MediaRefusal }[];
}

export interface MediaFetchOptions {
  provider: MediaProvider;
  /** Injected fetch (tests never reach the network). */
  fetchImpl: typeof fetch;
  /** The Authorization header for the provider's own API host only (Twilio: "Basic ..."). */
  auth?: string;
  timeoutMs?: number;
  /** Tests only: a smaller byte cap. */
  maxBytes?: number;
}

/** The type the first bytes say, or null. JPEG FF D8 FF; PNG 89 50 4E 47 0D 0A 1A 0A; WebP "RIFF" ???? "WEBP". */
export function sniffImageType(b: Uint8Array): VisionType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((x, i) => b[i] === x)) return 'image/png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Bytes needed before the type can be told. */
const SNIFF_BYTES = 12;

/**
 * A declared type that is plainly not one Stash reads (refused before downloading). Empty, unknown, generic binary and the three
 * image types are left to the bytes. FAIL-SAFE: this only ever refuses; it never lets anything in (the magic bytes decide that).
 */
export function declaredUnsupported(contentType: string | undefined): boolean {
  const t = (contentType ?? '').split(';')[0].trim().toLowerCase();
  if (!t || t === 'unknown' || t === 'application/octet-stream' || t === 'binary/octet-stream') return false;
  return !['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'].includes(t);
}

/** Is this URL https and on the provider's list? */
export function hostAllowed(provider: MediaProvider, raw: string): { ok: true; url: URL } | { ok: false; why: 'not_https' | 'host' } {
  let url: URL;
  try { url = new URL(raw); } catch { return { ok: false, why: 'not_https' }; }
  if (url.protocol !== 'https:') return { ok: false, why: 'not_https' };
  if (url.username || url.password) return { ok: false, why: 'host' }; // credentials in a URL: never ours
  if (url.port && url.port !== '443') return { ok: false, why: 'host' };
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const ok = MEDIA_HOSTS[provider].some((h) => (h.startsWith('.') ? host.endsWith(h) && host.length > h.length : host === h));
  return ok ? { ok: true, url } : { ok: false, why: 'host' };
}

class Refused extends Error {
  constructor(readonly why: MediaRefusal) { super(why); }
}

/** Read a body into memory, stopping the moment it passes `max` bytes or turns out not to be an image Stash reads. */
async function readCapped(res: Response, max: number): Promise<{ bytes: Uint8Array; type: VisionType | 'heic' }> {
  const length = Number(res.headers.get('content-length'));
  if (Number.isFinite(length) && length > max) {
    await res.body?.cancel().catch(() => {});
    throw new Refused('too_big');
  }
  if (!res.body) throw new Refused('failed');
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let sniffed: VisionType | 'heic' | null = null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > max) throw new Refused('too_big');
      chunks.push(value);
      if (!sniffed && total >= SNIFF_BYTES) {
        const head = concat(chunks, total);
        sniffed = sniffImageType(head) ?? (isHeic(head) ? 'heic' : null);
        if (!sniffed) throw new Refused('type'); // a video or a PDF is not downloaded to the end
      }
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  }
  if (total === 0) throw new Refused('failed');
  const bytes = concat(chunks, total);
  const type = sniffed ?? sniffImageType(bytes) ?? (isHeic(bytes) ? 'heic' : null);
  if (!type) throw new Refused('type');
  return { bytes, type };
}

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

/** Fetch one picture: the allow-list on every hop, credentials only to the provider's API host, the byte cap, the type check. */
async function fetchOne(item: InboundMedia, o: MediaFetchOptions, signal: AbortSignal): Promise<VisionImage> {
  if (declaredUnsupported(item.contentType)) throw new Refused('type');
  const first = hostAllowed(o.provider, item.url);
  if (!first.ok) throw new Refused(first.why);
  let url = first.url;
  const max = o.maxBytes ?? MAX_IMAGE_BYTES;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const sendAuth = o.auth && url.hostname.toLowerCase() === AUTH_HOST[o.provider];
    let res: Response;
    try {
      res = await o.fetchImpl(url.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: { ...(sendAuth ? { Authorization: o.auth! } : {}), Accept: 'image/jpeg, image/png, image/webp, image/heic' },
        signal,
      });
    } catch {
      throw new Refused(signal.aborted ? 'timeout' : 'failed');
    }
    // An opaque redirect (a fetch that hides the Location) cannot be checked: refused.
    if (res.type === 'opaqueredirect') throw new Refused('redirect');
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => {});
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) throw new Refused('redirect');
      let next: URL;
      try { next = new URL(location, url); } catch { throw new Refused('redirect'); }
      const allowed = hostAllowed(o.provider, next.toString());
      if (!allowed.ok) throw new Refused('redirect');
      url = allowed.url;
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Refused('failed');
    }
    if (declaredUnsupported(res.headers.get('content-type') ?? undefined)) {
      await res.body?.cancel().catch(() => {});
      throw new Refused('type');
    }
    try {
      const { bytes, type } = await readCapped(res, max);
      if (type !== 'heic') return { bytes, contentType: type };
      // Round 6 X item 7: an iPhone's HEIC, as a PNG under the same byte cap. FAIL-SAFE: one that will not convert is refused.
      const png = await heicToPng(bytes, { maxBytes: max });
      if (!png) throw new Refused('type');
      return { bytes: png, contentType: 'image/png' };
    } catch (err) {
      if (err instanceof Refused) throw err;
      throw new Refused(signal.aborted ? 'timeout' : 'failed');
    }
  }
  throw new Refused('redirect');
}

/**
 * Fetch the pictures of one message: at most MAX_IMAGES, all within MEDIA_FETCH_TIMEOUT_MS. Never throws. What could not be read is
 * listed in `refused` by reason; what was read is in `images` (bytes in memory, type from the bytes).
 */
export async function fetchMedia(media: readonly InboundMedia[], o: MediaFetchOptions): Promise<MediaFetchResult> {
  const refused: MediaFetchResult['refused'] = [];
  const wanted = media.slice(0, MAX_IMAGES);
  media.slice(MAX_IMAGES).forEach((_m, k) => refused.push({ index: MAX_IMAGES + k, why: 'too_many' }));
  if (wanted.length === 0) return { images: [], refused };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), o.timeoutMs ?? MEDIA_FETCH_TIMEOUT_MS);
  try {
    const timedOut = new Promise<'timeout'>((resolve) => controller.signal.addEventListener('abort', () => resolve('timeout'), { once: true }));
    const results = await Promise.all(wanted.map(async (m) => {
      try {
        // A fetch that ignores the abort signal still ends at the limit.
        const r = await Promise.race([fetchOne(m, o, controller.signal), timedOut]);
        return r === 'timeout' ? ({ why: 'timeout' } as const) : r;
      } catch (err) {
        return { why: err instanceof Refused ? err.why : 'failed' } as const;
      }
    }));
    const images: VisionImage[] = [];
    results.forEach((r, index) => {
      if ('bytes' in r) images.push(r);
      else refused.push({ index, why: r.why });
    });
    refused.sort((a, b) => a.index - b.index);
    return { images, refused };
  } finally {
    clearTimeout(timer);
    controller.abort(); // anything still streaming stops here
  }
}

/** A base64 picture from the simulator (tests and the panel): decoded in memory with the same size and type rules as a fetch. */
export function decodeSimImage(data: string, maxBytes: number = MAX_IMAGE_BYTES): { ok: true; image: VisionImage } | { ok: false; why: 'too_big' | 'type' | 'failed' } {
  const b64 = String(data ?? '').replace(/^data:[^;,]*;base64,/i, '').replace(/\s+/g, '');
  if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { ok: false, why: 'failed' };
  if (Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0) > maxBytes) return { ok: false, why: 'too_big' };
  const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  if (bytes.byteLength === 0) return { ok: false, why: 'failed' };
  if (bytes.byteLength > maxBytes) return { ok: false, why: 'too_big' };
  const type = sniffImageType(bytes);
  return type ? { ok: true, image: { bytes, contentType: type } } : { ok: false, why: 'type' };
}
