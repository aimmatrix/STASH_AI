// Production readiness (23 Nov 2026, review R6-1): a copy of each verified daily backup OFF the Railway volume, so a lost or wiped volume
// does not take every backup with it. The backup file is already sealed (each record is AES-256-GCM with STORE_KEY), so the copy is
// safe to keep at another provider; without STORE_KEY nobody can read it.
//
// WHERE: any S3-compatible object store (Cloudflare R2, Backblaze B2, AWS S3), through its S3 API with path-style addresses:
//   BACKUP_S3_ENDPOINT          https://<account>.r2.cloudflarestorage.com, https://s3.<region>.backblazeb2.com, https://s3.<region>.amazonaws.com
//   BACKUP_S3_BUCKET            the bucket (make it private, with a lifecycle rule that deletes objects after 30 days)
//   BACKUP_S3_REGION            default "auto" (R2); B2 and AWS need their region, e.g. eu-central-003 or eu-west-2
//   BACKUP_S3_ACCESS_KEY_ID     a key that can write (and read the size of) objects in that bucket only
//   BACKUP_S3_SECRET_ACCESS_KEY its secret
//   BACKUP_S3_PREFIX            optional folder inside the bucket, e.g. "stash/"
// All of the first five set: on. None set: off (the server behaves as before; health says off-box backup is not set up). Some set: off,
// with one start-up line naming the missing ones.
//
// HOW: AWS Signature Version 4, written by hand over fetch (no SDK, no dependency): test/prodReadyOffsite.spec.ts checks the signer
// against AWS's published test vectors. One PUT per file, then a HEAD that must report the same size, or the copy does not count.
// MEMORY: the file is read twice as a stream (once for its SHA-256, which the signature covers, then for the upload); at most one read
// buffer is held at a time, never the whole file. SIZE LIMIT: one PUT takes at most 5 GiB (S3, R2 and B2 alike); a bigger file is refused
// with one line and counted as a failure (multipart upload would be the next step).
// SECRETS: the keys go only into the signature; no line ever carries a key, a signature, the bucket address or a file's contents.
import { createHash, createHmac } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { errorName } from '../log';
import { countOp } from '../opsCounters';

type Env = Record<string, string | undefined>;

export const OFFSITE_SETTINGS = ['BACKUP_S3_ENDPOINT', 'BACKUP_S3_BUCKET', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY'] as const;
/** One PUT carries at most this many bytes (S3's single-request limit, shared by R2 and B2). */
export const MAX_SINGLE_PUT_BYTES = 5 * 1024 ** 3;
/** The longest an upload may take (a few hundred MB on a slow link fits well inside). */
export const UPLOAD_TIMEOUT_MS = 30 * 60_000;
/** The size check afterwards. */
export const HEAD_TIMEOUT_MS = 30_000;

export interface OffsiteConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix: string;
}

/** Thrown by the upload with one plain line: never a key, a signature or an address. */
export class OffsiteError extends Error {}

const v = (env: Env, name: string): string => (env[name] ?? '').trim();

/** The settings, or null when off-box backup is not (fully) set up. The endpoint must be https (plain http only for a local test server). */
export function offsiteConfig(env: Env): OffsiteConfig | null {
  if (OFFSITE_SETTINGS.some((k) => v(env, k) === '')) return null;
  let url: URL;
  try { url = new URL(v(env, 'BACKUP_S3_ENDPOINT')); } catch { return null; }
  const local = url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
  if (url.protocol !== 'https:' && !local) return null;
  return {
    endpoint: `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`,
    bucket: v(env, 'BACKUP_S3_BUCKET'),
    region: v(env, 'BACKUP_S3_REGION') || 'auto',
    accessKeyId: v(env, 'BACKUP_S3_ACCESS_KEY_ID'),
    secretAccessKey: v(env, 'BACKUP_S3_SECRET_ACCESS_KEY'),
    prefix: v(env, 'BACKUP_S3_PREFIX'),
  };
}

/** Why off-box backup is off although some of its settings are set (names only), or null when it is on or wholly unset. */
export function offsitePartlySet(env: Env): string | null {
  const set = OFFSITE_SETTINGS.filter((k) => v(env, k) !== '');
  if (set.length === 0 || offsiteConfig(env)) return null;
  const missing = OFFSITE_SETTINGS.filter((k) => v(env, k) === '');
  return missing.length > 0
    ? `Off-box backup is not on: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set.`
    : 'Off-box backup is not on: BACKUP_S3_ENDPOINT must be an https address.';
}

// ---- AWS Signature Version 4 ---------------------------------------------------------------------------------------------------
export const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}
const hmac = (key: Buffer | string, data: string): Buffer => createHmac('sha256', key).update(data, 'utf8').digest();

/** RFC 3986 encoding as SigV4 wants it: everything but A-Z a-z 0-9 - . _ ~ is %XX (upper case). */
export function uriEncode(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** 20150830T123600Z from a Date. */
export function amzDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface SignInput {
  method: string;
  url: URL;
  /** Every header to sign (host included), any case; values are trimmed and inner spaces folded. */
  headers: Record<string, string>;
  /** The hex SHA-256 of the body (EMPTY_SHA256 for none). */
  payloadHash: string;
  region: string;
  service: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** The x-amz-date value (amzDate). */
  amzDate: string;
}

export interface Signed { canonicalRequest: string; stringToSign: string; signature: string; authorization: string; signedHeaders: string }

/**
 * Signs one request with SigV4 (header form). The path is used as it is in the URL (each segment already encoded once, as S3 wants);
 * the query is sorted by name, then value. Pure: the same input gives the same signature.
 */
export function signV4(i: SignInput): Signed {
  const day = i.amzDate.slice(0, 8);
  const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  const names = Object.keys(i.headers).map((k) => k.toLowerCase()).sort();
  const byName = new Map(Object.entries(i.headers).map(([k, val]) => [k.toLowerCase(), val.trim().replace(/\s+/g, ' ')]));
  const canonicalHeaders = names.map((n) => `${n}:${byName.get(n)}\n`).join('');
  const signedHeaders = names.join(';');
  const query = [...i.url.searchParams.entries()]
    .map(([k, val]) => [uriEncode(k), uriEncode(val)] as const)
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1))
    .map(([k, val]) => `${k}=${val}`).join('&');
  const canonicalRequest = [i.method.toUpperCase(), i.url.pathname || '/', query, canonicalHeaders, signedHeaders, i.payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', i.amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), i.service), 'aws4_request');
  const signature = createHmac('sha256', key).update(stringToSign, 'utf8').digest('hex');
  return {
    canonicalRequest, stringToSign, signature, signedHeaders,
    authorization: `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** The object's address, path style: <endpoint>/<bucket>/<prefix><name>, each segment encoded once. */
export function objectUrl(cfg: OffsiteConfig, name: string): URL {
  const key = `${cfg.prefix}${name}`.split('/').filter((s) => s !== '').map(uriEncode).join('/');
  return new URL(`${cfg.endpoint}/${uriEncode(cfg.bucket)}/${key}`);
}

/** The hex SHA-256 of a file, read as a stream (one buffer at a time). */
export async function sha256OfFile(file: string): Promise<string> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk as Buffer);
  return h.digest('hex');
}

function signedHeadersFor(cfg: OffsiteConfig, method: string, url: URL, payloadHash: string, now: Date): Record<string, string> {
  const date = amzDate(now);
  const headers = { host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': date };
  const s = signV4({ method, url, headers, payloadHash, region: cfg.region, service: 's3', accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, amzDate: date });
  // `host` is set by fetch itself from the address (the same value that was signed).
  return { 'x-amz-content-sha256': payloadHash, 'x-amz-date': date, authorization: s.authorization };
}

/**
 * Uploads `file` as object `name` and checks it with a HEAD (the size must match). Throws OffsiteError with one plain line; returns the
 * bytes copied. Streams the file (see the head of this file).
 */
export async function uploadFile(cfg: OffsiteConfig, file: string, name: string, o: { fetchImpl?: typeof fetch; now?: () => Date } = {}): Promise<{ bytes: number }> {
  const fetchImpl = o.fetchImpl ?? fetch;
  const now = o.now ?? (() => new Date());
  let size: number;
  try { size = statSync(file).size; } catch { throw new OffsiteError('the backup file could not be read'); }
  if (size > MAX_SINGLE_PUT_BYTES) throw new OffsiteError(`the backup is larger than ${MAX_SINGLE_PUT_BYTES / 1024 ** 3} GiB, the most one upload can carry`);
  const hash = await sha256OfFile(file);
  const url = objectUrl(cfg, name);
  let put: Response;
  try {
    put = await fetchImpl(url, {
      method: 'PUT',
      headers: { ...signedHeadersFor(cfg, 'PUT', url, hash, now()), 'content-length': String(size), 'content-type': 'application/octet-stream' },
      body: Readable.toWeb(createReadStream(file)) as unknown as BodyInit,
      // Node's fetch needs this for a streamed body.
      duplex: 'half',
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    } as RequestInit);
  } catch (err) {
    throw new OffsiteError(`the upload did not complete (${errorName(err)})`);
  }
  try { await put.arrayBuffer(); } catch { /* the body is only the store's note */ }
  if (!put.ok) throw new OffsiteError(`the store refused the upload (status ${put.status})`);
  let head: Response;
  try {
    head = await fetchImpl(url, { method: 'HEAD', headers: signedHeadersFor(cfg, 'HEAD', url, EMPTY_SHA256, now()), signal: AbortSignal.timeout(HEAD_TIMEOUT_MS) });
  } catch (err) {
    throw new OffsiteError(`the copy could not be checked (${errorName(err)})`);
  }
  if (!head.ok) throw new OffsiteError(`the copy could not be checked (status ${head.status})`);
  const got = Number(head.headers.get('content-length'));
  if (!Number.isFinite(got) || got !== size) throw new OffsiteError('the copy in the store is not the same size as the backup');
  return { bytes: size };
}

// ---- the daily run ----------------------------------------------------------------------------------------------------------------
export interface OffsiteBackup {
  /** Copies `file` off the volume (and the erasure list beside it, when there is one), then checks it. Never throws. One at a time. */
  upload(file: string): Promise<boolean>;
}

export function createOffsiteBackup(o: {
  cfg: OffsiteConfig;
  /** Told the time of each verified copy (store/backupStatus.ts keeps it across restarts). */
  onVerified: (at: Date, name: string) => void;
  log?: (line: string) => void;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  /** Small files sent with each backup (the erasure list, store/erasures.ts): uploaded under their own name, replaced each time. */
  alongside?: () => string[];
}): OffsiteBackup {
  const now = o.now ?? (() => new Date());
  let running: Promise<boolean> | null = null;
  return {
    upload(file) {
      if (running) return running.then(() => false);
      running = (async () => {
        const started = Date.now();
        try {
          const { bytes } = await uploadFile(o.cfg, file, basename(file), { fetchImpl: o.fetchImpl, now });
          // The erasure list goes with every copy, so a backup restored from the store can be cleaned of people deleted since (R6-5).
          for (const extra of o.alongside?.() ?? []) if (existsSync(extra)) await uploadFile(o.cfg, extra, basename(extra), { fetchImpl: o.fetchImpl, now });
          countOp('offsiteBackups');
          o.onVerified(now(), basename(file));
          o.log?.(`off-box backup copied and checked (${Math.round(bytes / 1024)} KB in ${Date.now() - started} ms)`);
          return true;
        } catch (err) {
          countOp('offsiteBackupFailures');
          o.log?.(`off-box backup failed: ${err instanceof OffsiteError ? err.message : errorName(err)}`);
          return false;
        }
      })().finally(() => { running = null; });
      return running;
    },
  };
}
