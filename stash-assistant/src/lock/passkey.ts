// Security run S4.1: passkey checks (WebAuthn) with node:crypto only, no dependency (owner decision D1).
//
// Adding one (navigator.credentials.create on the /verify page) is accepted only when ALL of these hold:
//   clientDataJSON.type is 'webauthn.create'; its challenge equals the one issued (constant time), unused and in time
//   (PASSKEY_CHALLENGE_TTL_MS) and issued for this verify link; its origin equals the origin of PUBLIC_BASE_URL exactly and it was not
//   made inside another site's frame; the authenticator data's rpIdHash is SHA-256 of the rp id; the user-present AND user-verified
//   flags are set; the credential id in the authenticator data is the id sent; the algorithm is ES256 (-7) or RS256 (-257) and the
//   key really is that kind; the key imports with crypto.createPublicKey({ format: 'der', type: 'spki' }).
// Checking one (navigator.credentials.get) is accepted only when ALL hold: type 'webauthn.get'; challenge, origin and rpIdHash as above;
//   user-present and user-verified set; the credential is one of THIS person's; the signature over authenticatorData ||
//   SHA-256(clientDataJSON) verifies with the stored key (crypto.verify; WebAuthn ES256 signatures are DER, so dsaEncoding 'der'); and
//   the sign count has not gone backwards (both above zero and the new one not higher: refused, and the route writes one operator line).
//
// Why attestation is NOT parsed (attestation: 'none' is asked for): adding a passkey is already authorised by a single-use link sent to
// the person's own chat, and the phone itself demands their face or finger before it makes one. Attestation would only say which make of
// authenticator it is; Stash does not restrict makes, so parsing it would add code (CBOR, certificate chains) and no protection.
//
// Stored in the person's sealed record only: the credential id, the public key (SPKI), the algorithm, the sign count and when it was
// added. Stash never sees a face or a fingerprint. The WebAuthn user handle is 16 random bytes made for this person: never the user id,
// never the phone. The phone's passkey list shows "Stash" and nothing personal.
//
// FAIL-SAFE: any check that cannot be completed means "not verified". A challenge is removed the moment a response is checked against it,
// whatever the outcome, so it can never be used twice. Nothing here logs; nothing here returns a challenge or key except as the options
// the page needs for this one person.
import { constants, createHash, createPublicKey, randomBytes, timingSafeEqual, verify as cryptoVerify, type KeyObject } from 'node:crypto';
import type { PasskeyCredential, UserState } from '../types';
import {
  PASSKEY_ALGS, PASSKEY_CHALLENGE_TTL_MS, PASSKEY_DISPLAY_NAME, PASSKEY_PROMPT_TIMEOUT_MS, PASSKEYS_MAX, relyingParty, tempDomainProblem,
  type RelyingParty,
} from './config';
import type { FactorFailure, FactorResult, SecondFactor, StartResult } from './secondFactor';

type Env = Record<string, string | undefined>;

// ---- what the page gets and sends (all binary values base64url) -----------------------------------------------------------------------

export interface CreationOptionsJSON {
  challenge: string;
  rp: { id: string; name: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: { type: 'public-key'; alg: number }[];
  timeout: number;
  authenticatorSelection: { userVerification: 'required'; residentKey: 'preferred' };
  attestation: 'none';
  excludeCredentials: { type: 'public-key'; id: string }[];
}

export interface RequestOptionsJSON {
  challenge: string;
  rpId: string;
  allowCredentials: { type: 'public-key'; id: string }[];
  userVerification: 'required';
  timeout: number;
}

/** What the page sends after create: credential id, response.getPublicKey(), getPublicKeyAlgorithm(), getAuthenticatorData(), clientDataJSON. */
export interface RegistrationJSON { id: string; publicKey: string; alg: number; authenticatorData: string; clientDataJSON: string }
/** What the page sends after get. */
export interface AssertionJSON { id: string; authenticatorData: string; clientDataJSON: string; signature: string; userHandle?: string }

// ---- small pieces ---------------------------------------------------------------------------------------------------------------------

const FLAG_UP = 0x01;
const FLAG_UV = 0x04;
const FLAG_AT = 0x40;
/** rpIdHash (32) + flags (1) + signCount (4). */
const AUTH_DATA_MIN = 37;
const B64URL = /^[A-Za-z0-9_-]*$/;
/** Generous caps on what the page may send: an RSA 4096 SPKI is ~550 bytes; nothing real comes near these. */
const MAX_FIELD = 8192;

const sha256 = (b: Buffer | string): Buffer => createHash('sha256').update(b).digest();

function b64(raw: unknown, max = MAX_FIELD): Buffer | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > max || !B64URL.test(raw)) return null;
  return Buffer.from(raw, 'base64url');
}

/** Constant-time equality of two byte strings (a length difference is answered at once: lengths are not secret). */
function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

interface ClientData { type: string; challenge: string; origin: string; crossOrigin?: unknown }

function clientDataOf(buf: Buffer): ClientData | null {
  try {
    const v = JSON.parse(buf.toString('utf8')) as Record<string, unknown>;
    if (!v || typeof v !== 'object' || typeof v.type !== 'string' || typeof v.challenge !== 'string' || typeof v.origin !== 'string') return null;
    return { type: v.type, challenge: v.challenge, origin: v.origin, crossOrigin: v.crossOrigin };
  } catch { return null; }
}

interface AuthData { rpIdHash: Buffer; flags: number; signCount: number; credentialId?: Buffer }

function authDataOf(buf: Buffer): AuthData | null {
  if (buf.length < AUTH_DATA_MIN) return null;
  const flags = buf[32]!;
  const out: AuthData = { rpIdHash: buf.subarray(0, 32), flags, signCount: buf.readUInt32BE(33) };
  if (flags & FLAG_AT) {
    // attestedCredentialData: aaguid (16), credentialIdLength (2), credentialId, then the COSE key (not parsed: the page sends the SPKI).
    if (buf.length < AUTH_DATA_MIN + 18) return null;
    const len = buf.readUInt16BE(AUTH_DATA_MIN + 16);
    const from = AUTH_DATA_MIN + 18;
    if (len === 0 || buf.length < from + len) return null;
    out.credentialId = buf.subarray(from, from + len);
  }
  return out;
}

/** The key, if it imports as SPKI and is the kind the algorithm names (ES256 = P-256 EC, RS256 = RSA of 2048 bits or more). */
function importKey(spki: Buffer, alg: number): { key: KeyObject } | { why: 'alg' | 'key' } {
  let key: KeyObject;
  try { key = createPublicKey({ key: spki, format: 'der', type: 'spki' }); } catch { return { why: 'key' }; }
  if (alg === -7) {
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return { why: 'alg' };
  } else if (alg === -257) {
    if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return { why: 'alg' };
  } else {
    return { why: 'alg' };
  }
  return { key };
}

function signatureOk(key: KeyObject, alg: number, data: Buffer, sig: Buffer): boolean {
  try {
    if (alg === -7) return cryptoVerify('sha256', data, { key, dsaEncoding: 'der' }, sig);
    if (alg === -257) return cryptoVerify('sha256', data, { key, padding: constants.RSA_PKCS1_PADDING }, sig);
    return false;
  } catch { return false; }
}

const fail = (why: FactorFailure): { ok: false; why: FactorFailure } => ({ ok: false, why });

// ---- the person's passkey record --------------------------------------------------------------------------------------------------

/** The person's passkey record, made (with a fresh 16-byte user handle) the first time it is needed. */
export function passkeyRecord(state: UserState): NonNullable<UserState['passkey']> {
  if (!state.passkey) state.passkey = { userHandle: randomBytes(16).toString('base64url'), creds: [] };
  return state.passkey;
}

export function passkeysOf(state: UserState): PasskeyCredential[] {
  return state.passkey?.creds ?? [];
}

/** A new challenge (32 random bytes) for this ceremony and this verify link; it replaces any earlier one. */
function issueChallenge(state: UserState, ceremony: 'create' | 'get', token: string, now: Date): string {
  const value = randomBytes(32).toString('base64url');
  passkeyRecord(state).challenge = { value, ceremony, at: now.toISOString(), token };
  return value;
}

/**
 * The common checks of both ceremonies, on clientDataJSON and the authenticator data. The challenge is TAKEN (removed) first, so it is
 * single use whatever happens next.
 */
function commonChecks(
  state: UserState, rp: RelyingParty, ceremony: 'create' | 'get', token: string, now: Date, clientDataRaw: Buffer, authRaw: Buffer,
): { ok: true; auth: AuthData } | { ok: false; why: FactorFailure } {
  const issued = state.passkey?.challenge;
  if (state.passkey) delete state.passkey.challenge;
  const cd = clientDataOf(clientDataRaw);
  if (!cd) return fail('malformed');
  if (cd.type !== (ceremony === 'create' ? 'webauthn.create' : 'webauthn.get')) return fail('type');
  if (!issued || issued.ceremony !== ceremony || issued.token !== token) return fail('challenge');
  const sent = b64(cd.challenge, 256);
  if (!sent || !sameBytes(sent, Buffer.from(issued.value, 'base64url'))) return fail('challenge');
  const at = new Date(issued.at).getTime();
  if (!Number.isFinite(at) || now.getTime() - at > PASSKEY_CHALLENGE_TTL_MS || now.getTime() < at) return fail('expired');
  // Exactly the origin of PUBLIC_BASE_URL; a page framed inside another site is refused even though the CSP forbids framing.
  if (cd.origin !== rp.origin || cd.crossOrigin === true) return fail('origin');
  const auth = authDataOf(authRaw);
  if (!auth) return fail('malformed');
  if (!sameBytes(auth.rpIdHash, sha256(rp.id))) return fail('rp_id');
  if (!(auth.flags & FLAG_UP)) return fail('user_present');
  if (!(auth.flags & FLAG_UV)) return fail('user_verified');
  return { ok: true, auth };
}

// ---- the two ceremonies ------------------------------------------------------------------------------------------------------------

export interface PasskeyOptions {
  /** The public base URL (PUBLIC_BASE_URL): its origin is the one origin accepted, its host the default rp id. */
  baseUrl: string;
  env?: Env;
  /** True when a credential id is already some OTHER person's (the route scans the store). Absent: not checked. */
  takenElsewhere?: (credentialId: string) => boolean;
}

export function startEnrol(state: UserState, o: PasskeyOptions, token: string, now: Date): StartResult<CreationOptionsJSON> {
  const env = o.env ?? process.env;
  const rp = relyingParty(o.baseUrl, env);
  if (!rp) return fail('off');
  if (tempDomainProblem(o.baseUrl, env)) return fail('temporary_domain');
  if (passkeysOf(state).length >= PASSKEYS_MAX) return fail('too_many');
  const rec = passkeyRecord(state);
  const challenge = issueChallenge(state, 'create', token, now);
  return {
    ok: true,
    options: {
      challenge,
      rp: { id: rp.id, name: PASSKEY_DISPLAY_NAME },
      user: { id: rec.userHandle, name: PASSKEY_DISPLAY_NAME, displayName: PASSKEY_DISPLAY_NAME },
      pubKeyCredParams: PASSKEY_ALGS.map((alg) => ({ type: 'public-key' as const, alg })),
      timeout: PASSKEY_PROMPT_TIMEOUT_MS,
      authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none',
      excludeCredentials: rec.creds.map((c) => ({ type: 'public-key' as const, id: c.id })),
    },
  };
}

export function enrol(state: UserState, o: PasskeyOptions, response: unknown, token: string, now: Date): FactorResult {
  const env = o.env ?? process.env;
  const rp = relyingParty(o.baseUrl, env);
  // FAIL-SAFE: the address and the count are checked again here, not only when the challenge was issued.
  if (!rp) { if (state.passkey) delete state.passkey.challenge; return fail('off'); }
  if (tempDomainProblem(o.baseUrl, env)) { if (state.passkey) delete state.passkey.challenge; return fail('temporary_domain'); }
  const r = (response && typeof response === 'object' ? response : {}) as Partial<RegistrationJSON>;
  const clientData = b64(r.clientDataJSON);
  const authRaw = b64(r.authenticatorData);
  const idRaw = b64(r.id, 1024);
  const spki = b64(r.publicKey);
  if (!clientData || !authRaw || !idRaw || !spki || typeof r.alg !== 'number') {
    if (state.passkey) delete state.passkey.challenge;
    return fail('malformed');
  }
  const common = commonChecks(state, rp, 'create', token, now, clientData, authRaw);
  if (!common.ok) return common;
  if (!PASSKEY_ALGS.includes(r.alg)) return fail('alg');
  const imported = importKey(spki, r.alg);
  if ('why' in imported) return fail(imported.why);
  if (!common.auth.credentialId || !sameBytes(common.auth.credentialId, idRaw)) return fail('credential_id');
  const id = idRaw.toString('base64url');
  const rec = passkeyRecord(state);
  if (rec.creds.length >= PASSKEYS_MAX) return fail('too_many');
  if (rec.creds.some((c) => c.id === id) || o.takenElsewhere?.(id)) return fail('credential_id');
  rec.creds.push({ id, publicKey: spki.toString('base64url'), alg: r.alg, signCount: common.auth.signCount, addedAt: now.toISOString() });
  return { ok: true, credentialId: id };
}

export function startVerify(state: UserState, o: PasskeyOptions, token: string, now: Date): StartResult<RequestOptionsJSON> {
  const rp = relyingParty(o.baseUrl, o.env ?? process.env);
  if (!rp) return fail('off');
  const creds = passkeysOf(state);
  if (creds.length === 0) return fail('no_credentials');
  const challenge = issueChallenge(state, 'get', token, now);
  return {
    ok: true,
    options: {
      challenge, rpId: rp.id, userVerification: 'required', timeout: PASSKEY_PROMPT_TIMEOUT_MS,
      allowCredentials: creds.map((c) => ({ type: 'public-key' as const, id: c.id })),
    },
  };
}

export function verify(state: UserState, o: PasskeyOptions, response: unknown, token: string, now: Date): FactorResult {
  const rp = relyingParty(o.baseUrl, o.env ?? process.env);
  if (!rp) { if (state.passkey) delete state.passkey.challenge; return fail('off'); }
  const r = (response && typeof response === 'object' ? response : {}) as Partial<AssertionJSON>;
  const clientData = b64(r.clientDataJSON);
  const authRaw = b64(r.authenticatorData);
  const idRaw = b64(r.id, 1024);
  const sig = b64(r.signature);
  const handle = r.userHandle === undefined || r.userHandle === null || r.userHandle === '' ? null : b64(r.userHandle, 256);
  if (!clientData || !authRaw || !idRaw || !sig || (r.userHandle && !handle)) {
    if (state.passkey) delete state.passkey.challenge;
    return fail('malformed');
  }
  const common = commonChecks(state, rp, 'get', token, now, clientData, authRaw);
  if (!common.ok) return common;
  const id = idRaw.toString('base64url');
  // Only THIS person's passkeys: another person's credential id (or one never seen) is refused.
  const cred = passkeysOf(state).find((c) => c.id === id);
  if (!cred) return fail('unknown_credential');
  if (handle && !sameBytes(handle, Buffer.from(state.passkey!.userHandle, 'base64url'))) return fail('user_handle');
  if (!PASSKEY_ALGS.includes(cred.alg)) return fail('alg');
  const imported = importKey(Buffer.from(cred.publicKey, 'base64url'), cred.alg);
  if ('why' in imported) return fail(imported.why);
  if (!signatureOk(imported.key, cred.alg, Buffer.concat([authRaw, sha256(clientData)]), sig)) return fail('signature');
  const n = common.auth.signCount;
  // A counter that did not go up, when both sides count, can mean a copied passkey. Refused; the route writes the operator line.
  if (cred.signCount > 0 && n > 0 && n <= cred.signCount) return fail('sign_count');
  if (n > cred.signCount) cred.signCount = n;
  return { ok: true, credentialId: id };
}

/** The SecondFactor (lock/secondFactor.ts) backed by passkeys. */
export function createPasskeyFactor(o: PasskeyOptions): SecondFactor<CreationOptionsJSON, RequestOptionsJSON> {
  return {
    kind: 'passkey',
    startEnrol: (state, token, now) => startEnrol(state, o, token, now),
    enrol: (state, response, token, now) => enrol(state, o, response, token, now),
    startVerify: (state, token, now) => startVerify(state, o, token, now),
    verify: (state, response, token, now) => verify(state, o, response, token, now),
  };
}
