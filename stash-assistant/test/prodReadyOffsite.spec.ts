// Production readiness (23 Nov 2026, review R6-1): every verified daily backup is copied OFF the volume to S3-compatible storage, signed
// by hand with AWS Signature Version 4 (no SDK). The signer is checked against AWS's own published examples; the upload against a fake
// store (an injected fetch). No network.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import {
  EMPTY_SHA256, MAX_SINGLE_PUT_BYTES, createOffsiteBackup, objectUrl, offsiteConfig, offsitePartlySet, sha256Hex, sha256OfFile, signV4, uploadFile,
  type OffsiteConfig,
} from '../src/store/offsite';

let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-offsite-')); resetOpsCounts(); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

// ---- AWS's published SigV4 examples -------------------------------------------------------------------------------------------------
// 1. The SigV4 test suite (docs.aws.amazon.com, "Signature Version 4 test suite"): credentials AKIDEXAMPLE /
//    wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY, region us-east-1, service "service", 20150830T123600Z.
const SUITE = { region: 'us-east-1', service: 'service', accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', amzDate: '20150830T123600Z' };
const SUITE_HEADERS = { host: 'example.amazonaws.com', 'x-amz-date': '20150830T123600Z' };
// 2. The S3 examples (Amazon S3 API reference, "Signature Calculations for the Authorization Header: Transferring Payload in a Single
//    Chunk"): AKIAIOSFODNN7EXAMPLE / wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY, us-east-1, s3, 20130524T000000Z, bucket examplebucket.
const S3 = { region: 'us-east-1', service: 's3', accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', amzDate: '20130524T000000Z' };
const S3_HOST = 'examplebucket.s3.amazonaws.com';

describe('SigV4 signer: AWS published test vectors', () => {
  it('get-vanilla: the canonical request, string to sign and signature are AWS\'s', () => {
    const s = signV4({ ...SUITE, method: 'GET', url: new URL('https://example.amazonaws.com/'), headers: SUITE_HEADERS, payloadHash: EMPTY_SHA256 });
    expect(s.canonicalRequest).toBe('GET\n/\n\nhost:example.amazonaws.com\nx-amz-date:20150830T123600Z\n\nhost;x-amz-date\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(s.stringToSign).toBe('AWS4-HMAC-SHA256\n20150830T123600Z\n20150830/us-east-1/service/aws4_request\nbb579772317eb040ac9ed261061d46c1f17a8133879d6129b6e1c25292927e63');
    expect(s.signature).toBe('5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31');
    expect(s.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31');
  });

  it('post-vanilla', () => {
    expect(signV4({ ...SUITE, method: 'POST', url: new URL('https://example.amazonaws.com/'), headers: SUITE_HEADERS, payloadHash: EMPTY_SHA256 }).signature)
      .toBe('5da7c1a2acd57cee7505fc6676e4e544621c30862966e37dddb68e92efbe5d6b');
  });

  it('get-vanilla-query-order-key-case: the query is sorted by name', () => {
    expect(signV4({ ...SUITE, method: 'GET', url: new URL('https://example.amazonaws.com/?Param2=value2&Param1=value1'), headers: SUITE_HEADERS, payloadHash: EMPTY_SHA256 }).signature)
      .toBe('b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500');
  });

  it('S3 GET Object (with a Range header)', () => {
    const s = signV4({ ...S3, method: 'GET', url: new URL(`https://${S3_HOST}/test.txt`), headers: { host: S3_HOST, range: 'bytes=0-9', 'x-amz-content-sha256': EMPTY_SHA256, 'x-amz-date': S3.amzDate }, payloadHash: EMPTY_SHA256 });
    expect(s.signedHeaders).toBe('host;range;x-amz-content-sha256;x-amz-date');
    expect(s.signature).toBe('f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  });

  it('S3 PUT Object: a body hash, an encoded key ($ as %24) and extra headers', () => {
    const payloadHash = sha256Hex('Welcome to Amazon S3.');
    expect(payloadHash).toBe('44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072');
    const s = signV4({
      ...S3, method: 'PUT', url: new URL(`https://${S3_HOST}/test%24file.text`), payloadHash,
      headers: { host: S3_HOST, date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-content-sha256': payloadHash, 'x-amz-date': S3.amzDate, 'x-amz-storage-class': 'REDUCED_REDUNDANCY' },
    });
    expect(s.signature).toBe('98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd');
  });

  it('S3 GET Bucket Lifecycle (a query name with no value) and GET Bucket list (two query values)', () => {
    const h = { host: S3_HOST, 'x-amz-content-sha256': EMPTY_SHA256, 'x-amz-date': S3.amzDate };
    expect(signV4({ ...S3, method: 'GET', url: new URL(`https://${S3_HOST}/?lifecycle`), headers: h, payloadHash: EMPTY_SHA256 }).signature)
      .toBe('fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543');
    expect(signV4({ ...S3, method: 'GET', url: new URL(`https://${S3_HOST}/?max-keys=2&prefix=J`), headers: h, payloadHash: EMPTY_SHA256 }).signature)
      .toBe('34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
  });
});

// ---- settings --------------------------------------------------------------------------------------------------------------------
const FULL = {
  BACKUP_S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com', BACKUP_S3_BUCKET: 'stash-backups',
  BACKUP_S3_ACCESS_KEY_ID: 'AKIDTEST', BACKUP_S3_SECRET_ACCESS_KEY: 'secret-test-value',
};

describe('settings', () => {
  it('all four set: on, region "auto" by default; none set: off and quiet; some set: off, naming the missing ones (never a value)', () => {
    expect(offsiteConfig(FULL)).toMatchObject({ endpoint: 'https://acct.r2.cloudflarestorage.com', bucket: 'stash-backups', region: 'auto', prefix: '' });
    expect(offsiteConfig({ ...FULL, BACKUP_S3_REGION: 'eu-central-003', BACKUP_S3_PREFIX: 'stash/' })).toMatchObject({ region: 'eu-central-003', prefix: 'stash/' });
    expect(offsiteConfig({})).toBeNull();
    expect(offsitePartlySet({})).toBeNull();
    const partly = offsitePartlySet({ BACKUP_S3_BUCKET: 'b', BACKUP_S3_SECRET_ACCESS_KEY: 'very-secret' });
    expect(partly).toContain('BACKUP_S3_ENDPOINT');
    expect(partly).toContain('BACKUP_S3_ACCESS_KEY_ID');
    expect(partly).not.toContain('very-secret');
  });

  it('a plain http endpoint is refused (except a local test server)', () => {
    expect(offsiteConfig({ ...FULL, BACKUP_S3_ENDPOINT: 'http://s3.example.com' })).toBeNull();
    expect(offsitePartlySet({ ...FULL, BACKUP_S3_ENDPOINT: 'http://s3.example.com' })).toMatch(/https/);
    expect(offsiteConfig({ ...FULL, BACKUP_S3_ENDPOINT: 'http://127.0.0.1:9000' })).not.toBeNull();
  });

  it('path-style object address: endpoint, bucket, prefix and the name, each segment encoded once', () => {
    const cfg = offsiteConfig({ ...FULL, BACKUP_S3_PREFIX: 'stash/prod/' })!;
    expect(objectUrl(cfg, 'daily-2026-11-23.sqlite').href).toBe('https://acct.r2.cloudflarestorage.com/stash-backups/stash/prod/daily-2026-11-23.sqlite');
  });
});

// ---- the upload, against a fake store -------------------------------------------------------------------------------------------
interface Put { method: string; url: string; headers: Headers; bytes: Buffer }
function fakeStore(o: { putStatus?: number; headSize?: (stored: number) => number; headStatus?: number; throwOnPut?: boolean } = {}) {
  const seen: Put[] = [];
  const objects = new Map<string, Buffer>();
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    let bytes = Buffer.alloc(0);
    if (init?.body) {
      const chunks: Buffer[] = [];
      for await (const c of init.body as unknown as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(c));
      bytes = Buffer.concat(chunks);
    }
    seen.push({ method: init?.method ?? 'GET', url, headers, bytes });
    if (init?.method === 'PUT') {
      if (o.throwOnPut) throw new Error('socket hang up');
      if ((o.putStatus ?? 200) !== 200) return new Response('<Error/>', { status: o.putStatus });
      objects.set(url, bytes);
      return new Response('', { status: 200 });
    }
    const stored = objects.get(url);
    if (!stored) return new Response(null, { status: 404 });
    return new Response(null, { status: o.headStatus ?? 200, headers: { 'content-length': String(o.headSize ? o.headSize(stored.length) : stored.length) } });
  }) as typeof fetch;
  return { fn, seen, objects };
}

const cfg = (): OffsiteConfig => offsiteConfig({ ...FULL, BACKUP_S3_PREFIX: 'stash/' })!;
const NOW = () => new Date('2026-11-23T03:05:00Z');

describe('upload and check', () => {
  it('PUTs the whole file streamed, signed (the body hash is signed), then HEADs it and the sizes match', async () => {
    const file = join(dir, 'daily-2026-11-23.sqlite');
    const body = Buffer.alloc(300_000, 7);
    writeFileSync(file, body);
    const s = fakeStore();
    expect(await uploadFile(cfg(), file, 'daily-2026-11-23.sqlite', { fetchImpl: s.fn, now: NOW })).toEqual({ bytes: 300_000 });
    const [put, head] = s.seen;
    expect(put.method).toBe('PUT');
    expect(put.url).toBe('https://acct.r2.cloudflarestorage.com/stash-backups/stash/daily-2026-11-23.sqlite');
    expect(put.bytes.equals(body)).toBe(true);
    expect(put.headers.get('content-length')).toBe('300000');
    expect(put.headers.get('x-amz-content-sha256')).toBe(sha256Hex(body));
    expect(put.headers.get('x-amz-date')).toBe('20261123T030500Z');
    expect(put.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDTEST\/20261123\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    expect(put.headers.get('authorization')).not.toContain('secret-test-value');
    expect(head.method).toBe('HEAD');
    expect(head.headers.get('x-amz-content-sha256')).toBe(EMPTY_SHA256);
    expect(await sha256OfFile(file)).toBe(sha256Hex(body));
  });

  it('refused, unchecked or the wrong size: an error with one plain line, never the address or a key', async () => {
    const file = join(dir, 'daily-2026-11-23.sqlite');
    writeFileSync(file, Buffer.alloc(1000, 1));
    const cases: [ReturnType<typeof fakeStore>, RegExp][] = [
      [fakeStore({ putStatus: 403 }), /refused the upload \(status 403\)/],
      [fakeStore({ throwOnPut: true }), /did not complete/],
      [fakeStore({ headStatus: 500 }), /could not be checked \(status 500\)/],
      [fakeStore({ headSize: (n) => n - 1 }), /not the same size/],
    ];
    for (const [s, why] of cases) {
      const err = await uploadFile(cfg(), file, 'daily-2026-11-23.sqlite', { fetchImpl: s.fn, now: NOW }).then(() => null, (e: Error) => e);
      expect(err?.message).toMatch(why);
      expect(err?.message).not.toMatch(/cloudflarestorage|secret-test-value|AKIDTEST/);
    }
  });

  it('the size limit is a single PUT (5 GiB)', () => {
    expect(MAX_SINGLE_PUT_BYTES).toBe(5 * 1024 ** 3);
  });
});

describe('the daily run (createOffsiteBackup)', () => {
  it('a verified copy: counted, its time recorded, the erasure list sent beside it; a failure: counted and logged, nothing recorded', async () => {
    const file = join(dir, 'daily-2026-11-23.sqlite');
    const erasures = join(dir, 'erasures.log');
    writeFileSync(file, Buffer.alloc(2048, 3));
    writeFileSync(erasures, 's1.sealed-line\n');
    const s = fakeStore();
    const verified: string[] = [];
    const lines: string[] = [];
    const run = createOffsiteBackup({ cfg: cfg(), fetchImpl: s.fn, now: NOW, onVerified: (at, name) => verified.push(`${at.toISOString()} ${name}`), log: (l) => lines.push(l), alongside: () => [erasures, join(dir, 'missing')] });
    expect(await run.upload(file)).toBe(true);
    expect(verified).toEqual(['2026-11-23T03:05:00.000Z daily-2026-11-23.sqlite']);
    expect([...s.objects.keys()].map((u) => u.split('/').pop())).toEqual(['daily-2026-11-23.sqlite', 'erasures.log']);
    expect(opsCounts().offsiteBackups).toBe(1);
    expect(lines[0]).toMatch(/^off-box backup copied and checked \(2 KB in \d+ ms\)$/);

    const bad = createOffsiteBackup({ cfg: cfg(), fetchImpl: fakeStore({ putStatus: 500 }).fn, now: NOW, onVerified: () => verified.push('no'), log: (l) => lines.push(l) });
    expect(await bad.upload(file)).toBe(false);
    expect(verified).toHaveLength(1);
    expect(opsCounts().offsiteBackupFailures).toBe(1);
    expect(lines[1]).toBe('off-box backup failed: the store refused the upload (status 500)');
    expect(lines.join('\n')).not.toMatch(/secret-test-value|AKIDTEST|cloudflarestorage/);
  });

  it('one upload at a time: a second call while one runs does not start another', async () => {
    const file = join(dir, 'daily-2026-11-23.sqlite');
    writeFileSync(file, Buffer.alloc(10, 1));
    const s = fakeStore();
    const run = createOffsiteBackup({ cfg: cfg(), fetchImpl: s.fn, now: NOW, onVerified: () => {} });
    const [a, b] = await Promise.all([run.upload(file), run.upload(file)]);
    expect([a, b]).toEqual([true, false]);
    expect(s.seen.filter((x) => x.method === 'PUT')).toHaveLength(1);
    expect(readFileSync(file).length).toBe(10);
  });
});
