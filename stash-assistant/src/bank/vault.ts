// Bank credentials at rest (task 2.1). The refresh token (TrueLayer) or account id (Mono) that lets Stash read
// new transactions is kept in the store ENCRYPTED: AES-256-GCM from node:crypto, no dependency, a fresh random
// nonce every time, and the user's id bound in as authenticated data so a sealed value cannot be moved to
// another user's record.
//
// The key is ONE environment variable, BANK_TOKEN_KEY: 32 random bytes as 64 hex characters or as base64
// (generate: `openssl rand -hex 32`). With no key (or a bad one) nothing is stored: seal() throws, unless the
// run is the simulator (SIMULATOR=1) or a test, where a clearly marked "plain" value is allowed so the local
// demo works without setup. A token is never written to a log; errors here say what is wrong, never the value.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** The environment variable that holds the key. */
export const KEY_ENV = 'BANK_TOKEN_KEY';

const SEALED = 'v1.';
const PLAIN = 'plain.';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class VaultError extends Error {}

export interface Vault {
  /** True when a valid key is set: credentials can be stored for real. */
  readonly keyed: boolean;
  /** True when a credential can be stored at all (keyed, or the simulator / a test with no key). */
  readonly canStore: boolean;
  /** The stored form of a secret for this user. Throws VaultError when there is no key and this is not the simulator or a test. */
  seal(secret: string, userId: string): string;
  /** The secret from its stored form. Throws VaultError when it was tampered with, belongs to another user, or the key is wrong. */
  open(stored: string, userId: string): string;
}

/** A 32-byte key from 64 hex characters or base64; null when missing or the wrong size (also used by the store: store/sqlite.ts). */
export function readKey(raw: string | undefined): Buffer | null {
  const v = raw?.trim();
  if (!v) return null;
  const key = /^[0-9a-fA-F]{64}$/.test(v) ? Buffer.from(v, 'hex') : Buffer.from(v, 'base64');
  return key.length === 32 ? key : null;
}

/** Security run S5.1 (store/rekey.ts): does this text have the form of a value sealed by the vault (it may still not open)? */
export function looksVaultSealed(value: string): boolean {
  return value.startsWith(SEALED) && value.length > SEALED.length;
}

/** Simulator or test: the only places a credential may be kept without a key. */
export function mayStorePlain(env: Record<string, string | undefined>): boolean {
  return env.SIMULATOR === '1' || env.NODE_ENV === 'test' || !!env.VITEST;
}

export function createVault(env: Record<string, string | undefined>): Vault {
  const key = readKey(env[KEY_ENV]);
  const plainOk = mayStorePlain(env);
  const wrongKey = !!env[KEY_ENV]?.trim() && key === null;
  return {
    keyed: key !== null,
    canStore: key !== null || plainOk,
    seal(secret, userId) {
      if (!secret) throw new VaultError('There is nothing to store.');
      if (!key) {
        if (wrongKey) throw new VaultError(`${KEY_ENV} is not 32 bytes (64 hex characters or base64), so the bank credential was not stored.`);
        if (plainOk) return `${PLAIN}${Buffer.from(secret, 'utf8').toString('base64url')}`;
        throw new VaultError(`${KEY_ENV} is not set, so the bank credential was not stored.`);
      }
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(userId, 'utf8'));
      const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
      return `${SEALED}${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`;
    },
    open(stored, userId) {
      if (stored.startsWith(PLAIN)) {
        if (!plainOk) throw new VaultError('A plain bank credential cannot be read outside the simulator.');
        // Hardening B10 (DAT-8): once a key is set, a plain value is never read (anyone who can write the database could plant one).
        if (key) throw new VaultError('A plain bank credential cannot be read once a key is set.');
        return Buffer.from(stored.slice(PLAIN.length), 'base64url').toString('utf8');
      }
      if (!stored.startsWith(SEALED)) throw new VaultError('The stored bank credential is not in a known format.');
      if (!key) throw new VaultError(`${KEY_ENV} is not set, so the stored bank credential cannot be read.`);
      const raw = Buffer.from(stored.slice(SEALED.length), 'base64url');
      if (raw.length <= IV_BYTES + TAG_BYTES) throw new VaultError('The stored bank credential is damaged.');
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES));
        decipher.setAAD(Buffer.from(userId, 'utf8'));
        decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
        return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
      } catch {
        throw new VaultError('The stored bank credential could not be read (wrong key, wrong user, or damaged).');
      }
    },
  };
}
