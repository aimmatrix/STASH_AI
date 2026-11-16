// Security run S4.1: the second factor, as a small interface. The one implementation is the passkey (lock/passkey.ts, WebAuthn with
// node:crypto only). Each ceremony is two steps: `start*` issues a single-use challenge (kept server side, in the person's sealed record)
// and returns the options the page hands to the browser; `enrol` / `verify` check what the browser sent back.
//
// FAIL-SAFE: any check that cannot be completed means "not verified". Every result that is not `{ ok: true }` is a refusal.
// Nothing here logs, and nothing here ever puts a challenge, a token or a key anywhere but the person's own record.
import type { UserState } from '../types';

/** Why a ceremony was refused. Fixed words only: safe to count, never carries a value. */
export type FactorFailure =
  | 'off'                // PASSKEY_ENABLED is not '1', or the base URL cannot be read
  | 'temporary_domain'   // adding one on a temporary address (lock/config.ts tempDomainProblem)
  | 'too_many'           // PASSKEYS_MAX already
  | 'no_credentials'     // checking one, but the person has none
  | 'malformed'          // the response could not be read
  | 'type'               // clientDataJSON.type is not the ceremony's
  | 'challenge'          // no challenge issued, used already, for another link or ceremony, or not equal
  | 'expired'            // the challenge is older than PASSKEY_CHALLENGE_TTL_MS
  | 'origin'             // not the origin of PUBLIC_BASE_URL exactly (or a cross-origin frame)
  | 'rp_id'              // rpIdHash is not SHA-256 of the rp id
  | 'user_present'       // the UP flag is not set
  | 'user_verified'      // the UV flag is not set (no face or finger)
  | 'alg'                // not ES256 or RS256, or the key does not match the algorithm
  | 'key'                // the public key does not import as SPKI
  | 'credential_id'      // the id in the authenticator data is not the id sent, or the id is already someone's
  | 'unknown_credential' // not one of THIS person's passkeys
  | 'user_handle'        // the authenticator named another person's handle
  | 'signature'          // the signature does not verify
  | 'sign_count';        // the sign count went backwards (a copied passkey is possible): the route writes one operator line

export type FactorResult = { ok: true; credentialId: string } | { ok: false; why: FactorFailure };

export type StartResult<T> = { ok: true; options: T } | { ok: false; why: FactorFailure };

export interface SecondFactor<CreateOptions = unknown, GetOptions = unknown> {
  readonly kind: 'passkey';
  /** Begin adding one: issues a challenge bound to the verify link `token`. Refused on a temporary address or at the maximum. */
  startEnrol(state: UserState, token: string, now: Date): StartResult<CreateOptions>;
  /** Check the browser's answer to startEnrol; on success the new credential is saved in `state` (the caller puts it). */
  enrol(state: UserState, response: unknown, token: string, now: Date): FactorResult;
  /** Begin checking one: issues a challenge bound to `token`, naming only this person's credentials. */
  startVerify(state: UserState, token: string, now: Date): StartResult<GetOptions>;
  /** Check the browser's answer to startVerify; on success the sign count is updated in `state` (the caller puts it). */
  verify(state: UserState, response: unknown, token: string, now: Date): FactorResult;
}
