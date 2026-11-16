// Security run S4.1 tests: a software authenticator built with node:crypto only. It makes REAL WebAuthn responses (the bytes a phone
// would send): ES256 (P-256, DER signatures) and RS256 (RSA 2048, PKCS#1 v1.5), authenticator data with the rpIdHash, flags, sign count
// and attested credential data (with a real COSE key), and clientDataJSON. Each knob lets a test break exactly one thing.
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

export type Alg = -7 | -257;

const sha256 = (b: Buffer | string): Buffer => createHash('sha256').update(b).digest();
const b64 = (b: Buffer): string => b.toString('base64url');

// ---- a tiny CBOR encoder (unsigned / negative ints, byte strings, maps): enough for a COSE key ----------------------------------------
function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 0x100) return Buffer.from([(major << 5) | 24, n]);
  if (n < 0x10000) { const b = Buffer.alloc(3); b[0] = (major << 5) | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = (major << 5) | 26; b.writeUInt32BE(n, 1); return b;
}
type Cbor = number | Buffer | Map<number, Cbor>;
function cbor(v: Cbor): Buffer {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  const parts: Buffer[] = [head(5, v.size)];
  for (const [k, val] of v) parts.push(cbor(k), cbor(val));
  return Buffer.concat(parts);
}

function coseKey(pub: KeyObject, alg: Alg): Buffer {
  const jwk = pub.export({ format: 'jwk' }) as Record<string, string>;
  const m = new Map<number, Cbor>();
  if (alg === -7) {
    m.set(1, 2).set(3, -7).set(-1, 1).set(-2, Buffer.from(jwk.x!, 'base64url')).set(-3, Buffer.from(jwk.y!, 'base64url'));
  } else {
    m.set(1, 3).set(3, -257).set(-1, Buffer.from(jwk.n!, 'base64url')).set(-2, Buffer.from(jwk.e!, 'base64url'));
  }
  return cbor(m);
}

export interface Knobs {
  /** clientDataJSON.origin (default: the origin given). */
  origin?: string;
  /** The rp id hashed into the authenticator data (default: the rp id given). */
  rpId?: string;
  /** clientDataJSON.type (default the right one). */
  type?: string;
  /** clientDataJSON.challenge (default: the challenge given). */
  challenge?: string;
  /** User present / user verified flags (default both set). */
  up?: boolean;
  uv?: boolean;
  /** The sign count to put in the authenticator data (default: the authenticator's own counter, moved on by one). */
  signCount?: number;
  /** The algorithm the page reports (default the key's own). */
  reportAlg?: number;
  /** Break the signature (one bit flipped). */
  badSignature?: boolean;
  /** clientDataJSON.crossOrigin. */
  crossOrigin?: boolean;
}

export interface SoftAuthenticator {
  alg: Alg;
  /** The credential id, base64url (set once create() has run). */
  credentialId: string;
  /** The answer to navigator.credentials.create, as the /verify page sends it. */
  create(o: { challenge: string; rpId: string; origin: string; userHandle: string }, k?: Knobs): {
    id: string; publicKey: string; alg: number; authenticatorData: string; clientDataJSON: string;
  };
  /** The answer to navigator.credentials.get, as the /verify page sends it. */
  get(o: { challenge: string; rpId: string; origin: string }, k?: Knobs): {
    id: string; authenticatorData: string; clientDataJSON: string; signature: string; userHandle?: string;
  };
  /** The authenticator's own counter (0 = a passkey that does not count, as synced passkeys usually are). */
  counter: number;
}

export function softAuthenticator(alg: Alg = -7, o: { counter?: number } = {}): SoftAuthenticator {
  const { publicKey, privateKey } = alg === -7
    ? generateKeyPairSync('ec', { namedCurve: 'P-256' })
    : generateKeyPairSync('rsa', { modulusLength: 2048 });
  const credId = randomBytes(32);
  let userHandle = '';
  const auth: SoftAuthenticator = {
    alg,
    credentialId: b64(credId),
    counter: o.counter ?? 0,
    create(p, k = {}) {
      userHandle = p.userHandle;
      const clientData = Buffer.from(JSON.stringify({
        type: k.type ?? 'webauthn.create', challenge: k.challenge ?? p.challenge, origin: k.origin ?? p.origin,
        ...(k.crossOrigin !== undefined ? { crossOrigin: k.crossOrigin } : {}),
      }));
      const flags = ((k.up ?? true) ? 0x01 : 0) | ((k.uv ?? true) ? 0x04 : 0) | 0x40;
      const count = Buffer.alloc(4); count.writeUInt32BE(k.signCount ?? auth.counter);
      const idLen = Buffer.alloc(2); idLen.writeUInt16BE(credId.length);
      const authData = Buffer.concat([sha256(k.rpId ?? p.rpId), Buffer.from([flags]), count, Buffer.alloc(16), idLen, credId, coseKey(publicKey, alg)]);
      return {
        id: b64(credId), publicKey: b64(publicKey.export({ format: 'der', type: 'spki' })), alg: k.reportAlg ?? alg,
        authenticatorData: b64(authData), clientDataJSON: b64(clientData),
      };
    },
    get(p, k = {}) {
      if (auth.counter > 0 && k.signCount === undefined) auth.counter += 1;
      const clientData = Buffer.from(JSON.stringify({
        type: k.type ?? 'webauthn.get', challenge: k.challenge ?? p.challenge, origin: k.origin ?? p.origin,
        ...(k.crossOrigin !== undefined ? { crossOrigin: k.crossOrigin } : {}),
      }));
      const flags = ((k.up ?? true) ? 0x01 : 0) | ((k.uv ?? true) ? 0x04 : 0);
      const count = Buffer.alloc(4); count.writeUInt32BE(k.signCount ?? auth.counter);
      const authData = Buffer.concat([sha256(k.rpId ?? p.rpId), Buffer.from([flags]), count]);
      const data = Buffer.concat([authData, sha256(clientData)]);
      // ES256: node signs EC keys as DER by default, exactly what a WebAuthn authenticator sends.
      const sig = alg === -7 ? sign('sha256', data, { key: privateKey, dsaEncoding: 'der' }) : sign('sha256', data, privateKey);
      if (k.badSignature) sig[sig.length - 1] ^= 0x01;
      return {
        id: b64(credId), authenticatorData: b64(authData), clientDataJSON: b64(clientData), signature: b64(sig),
        ...(userHandle ? { userHandle } : {}),
      };
    },
  };
  return auth;
}
