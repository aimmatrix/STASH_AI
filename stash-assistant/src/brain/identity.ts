// Who a record belongs to (Phase 3, task 3.2): user ids, link and pay tokens, and removing a user.
//
// Nothing here is built from a phone number. A phone number is public to anyone who knows the person, so it can never
// be (or be turned into) a key to their account. Lookups by number go through store.findByPhone; ids and tokens are
// random and mean nothing.
//
// FAIL-SAFE: when it is unclear whose request something is, nothing changes and nothing is sent. A token with no
// issue time, an unreadable one, or an old one counts as EXPIRED (the person texts Stash for a new link).
import { randomBytes } from 'node:crypto';
import type { Deps, IsoTime } from '../types';

/** 128 bits of randomness, url-safe. Used for user ids, link, re-link and pay tokens. */
const randomId = (): string => randomBytes(16).toString('base64url');

/** A new user's id: `u_` + 128 random bits. Never derived from the phone number. */
export function newUserId(): string {
  return `u_${randomId()}`;
}

/** A new link or pay token (128 bits, url-safe). */
export function newToken(): string {
  return randomId();
}

/** A token as it arrives in a URL or a query string: a short plain string, or nothing. Anything else never matches. */
export function cleanToken(raw: unknown): string {
  return typeof raw === 'string' && raw.length > 0 && raw.length <= 200 ? raw : '';
}

// ---- how long a token lives (named so the owner can change one number) ---------------------------------------------
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A bank-link page (/link/<token>) is valid this long after it was sent. After that the page says to text Stash, and texting sends a new one. */
export const LINK_TTL_MS = DAY;
/** The one re-link page (their bank consent ended). Longer: they may not open the text the same day. */
export const RELINK_TTL_MS = 7 * DAY;
/** The pay page (/pay/<token>). */
export const PAY_TOKEN_TTL_MS = 14 * DAY;
/** A text that carries a pay or re-link link always has at least this much life left on it: a nearly-expired token is replaced when the text is made. */
export const PAY_TOKEN_MIN_LIFE_MS = 7 * DAY;
export const RELINK_MIN_LIFE_MS = DAY;
/**
 * Hardening D1 (SRV-1): the billing-portal link (/billing/<token>) works this long after it was made, and once. A day, not 15 minutes
 * (owner, 17 Nov: least friction): a past-due note opened later the same day still works; single use keeps a forwarded copy dead.
 */
export const BILLING_TOKEN_TTL_MS = DAY;

/** Milliseconds since the token was issued, or null when the time is missing or unreadable (= treat as expired). */
function ageMs(issuedAt: IsoTime | undefined, now: Date): number | null {
  const at = issuedAt ? new Date(issuedAt).getTime() : NaN;
  return Number.isFinite(at) ? now.getTime() - at : null;
}

/** Is a token issued at `issuedAt` still good at `now`? Missing or unreadable time = not good. */
export function tokenLive(issuedAt: IsoTime | undefined, ttlMs: number, now: Date): boolean {
  const age = ageMs(issuedAt, now);
  return age !== null && age <= ttlMs;
}

/** Does a token need replacing before it goes out in a text: expired, or with less than `minLifeMs` left? */
export function tokenNeedsRenewal(issuedAt: IsoTime | undefined, ttlMs: number, minLifeMs: number, now: Date): boolean {
  const age = ageMs(issuedAt, now);
  return age === null || ttlMs - age < minLifeMs;
}

// ---- removing a user -----------------------------------------------------------------------------------------------
/**
 * Removes one user and takes back everything of theirs that lives outside their own record: their answers in the shared
 * category library and their keys in the shared price book. (Their own category rules, goals, memories, bank credential and every other field live on the record
 * and go with it.) Every place that removes a user goes through here, never straight to store.remove.
 */
export function removeUser(deps: Pick<Deps, 'store' | 'library'>, userId: string): void {
  deps.store.prices?.forgetUser(userId); // their price-book keys first (task 9.2): a crash between leaves the person, never an orphan key
  deps.store.remove(userId);
  deps.library?.forgetUser(userId);
}

/** Removes every user (the panel's "reset everything"), with the same clean-up as removeUser. */
export function removeAllUsers(deps: Pick<Deps, 'store' | 'library'>): void {
  for (const u of deps.store.list()) { deps.store.prices?.forgetUser(u.profile.userId); deps.library?.forgetUser(u.profile.userId); }
  deps.store.clear();
}
