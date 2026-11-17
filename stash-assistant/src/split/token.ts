// The request page's token and the small pure helpers around it (task 11.3). 11.1 makes the token when a split is saved, 11.3's page
// finds the split by it, and 11.4 reads the 'claimed' taps the page writes.
//
// Lookup follows the existing token pattern (brain/linking.ts findByPayToken): an exact match over store.list(), which both stores
// keep in memory (the SQLite store seals each blob on disk but lists from its cache), so no store-level index is needed.
//
// FAIL-SAFE: a token that is malformed, unknown, expired, on a cancelled split, on a split where nobody is left to pay, or (impossibly)
// on two splits finds NOTHING, and the page shows the same "not working" page for all of them.
import type { IsoTime, SplitBill, SplitPerson, Store, UserState } from '../types';
import { newToken, tokenLive } from '../brain/identity';

const DAY = 24 * 60 * 60 * 1000;
/** A request page works for this many days after its token was made (BUILD-LOOP-RESUME-4 task 11.3). */
export const SPLIT_LINK_DAYS = 60;
export const SPLIT_LINK_TTL_MS = SPLIT_LINK_DAYS * DAY;

/** What newSplitToken makes: 128 random bits as base64url, 22 characters. Anything else is never looked up. */
export const SPLIT_TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

/** A new request-page token: 128 random bits, url-safe (the same generator as link and pay tokens). */
export function newSplitToken(): string {
  return newToken();
}

/** 'https://stash.example/s/<token>'. */
export function splitLinkFor(publicBaseUrl: string, token: string): string {
  // SPLIT_LINK_BASE_URL (e.g. https://stashai.co.uk): the address people see; that site forwards /s/* to this server unchanged.
  const base = process.env.SPLIT_LINK_BASE_URL?.trim() || publicBaseUrl;
  return `${String(base ?? '').replace(/\/+$/, '')}/s/${token}`;
}

/** One person's own page on the request: '.../s/<token>/<ref>'. */
export function splitPersonLinkFor(publicBaseUrl: string, token: string, ref: string): string {
  return `${splitLinkFor(publicBaseUrl, token)}/${encodeURIComponent(ref)}`;
}

/** What is still owed by one person (never below zero). */
export function leftToPay(p: SplitPerson): number {
  return Math.max(0, p.owedMinor - Math.max(0, p.paidMinor ?? 0));
}

/** The people the page lists: everyone not cancelled. */
export function shownPeople(split: SplitBill): SplitPerson[] {
  return split.people.filter((p) => p.status !== 'cancelled');
}

/**
 * Does this split's page still work? Not cancelled, the token under SPLIT_LINK_DAYS old (a missing or unreadable time counts as
 * expired), and at least one person still open or claimed (it ends when everyone has paid).
 */
export function splitLinkLive(split: SplitBill, now: Date): boolean {
  if (split.cancelledAt) return false;
  if (!tokenLive(split.tokenAt, SPLIT_LINK_TTL_MS, now)) return false;
  return shownPeople(split).some((p) => p.status === 'open' || p.status === 'claimed');
}

/** The split (and whose it is) behind a live request-page token, or undefined. See the FAIL-SAFE note at the top. */
export function findSplitByToken(store: Pick<Store, 'list'>, token: string, now: Date): { state: UserState; split: SplitBill } | undefined {
  if (typeof token !== 'string' || !SPLIT_TOKEN_RE.test(token)) return undefined;
  let found: { state: UserState; split: SplitBill } | undefined;
  let count = 0;
  for (const state of store.list()) {
    for (const split of state.splits ?? []) {
      if (split.token === token) {
        count += 1;
        found = { state, split };
      }
    }
  }
  if (count !== 1 || !found || !splitLinkLive(found.split, now)) return undefined;
  return found;
}

/**
 * Hardening R6 (SRV-7): the one person whose own page key this is (split/token.ts newSplitToken shape only; a duplicate finds nobody).
 * The STASH-XXXX ref is never a key: it is printed on the shared page and used as a bank reference.
 */
export function personByKey(split: SplitBill, key: string): SplitPerson | undefined {
  if (typeof key !== 'string' || !SPLIT_TOKEN_RE.test(key)) return undefined;
  const hits = split.people.filter((p) => typeof p.key === 'string' && p.key === key);
  return hits.length === 1 ? hits[0] : undefined;
}

/** Hardening R6 (SRV-7): gives a person their own page key if they have none (a split made before keys). Returns it. Changes `p`. */
export function ensurePersonKey(p: SplitPerson): string {
  if (!p.key || !SPLIT_TOKEN_RE.test(p.key)) p.key = newSplitToken();
  return p.key;
}

/**
 * Hardening R6 (SRV-7): the link the "Split saved" forward carries. With one person to pay it is that person's own page (they can tap
 * "I've paid" there); with more it is the shared list, where anyone in the group can read but nobody can mark anyone paid.
 */
export function splitShareLinkFor(publicBaseUrl: string, split: SplitBill): string {
  const people = shownPeople(split);
  const only = people.length === 1 ? people[0] : undefined;
  return only?.key && SPLIT_TOKEN_RE.test(only.key) ? splitPersonLinkFor(publicBaseUrl, split.token, only.key) : splitLinkFor(publicBaseUrl, split.token);
}

/** The one person on a split with this exact ref (a duplicated ref finds nobody), or undefined. */
export function personByRef(split: SplitBill, ref: string): SplitPerson | undefined {
  const hits = split.people.filter((p) => p.ref === ref);
  return hits.length === 1 ? hits[0] : undefined;
}

export type ClaimOutcome = 'claimed' | 'unchanged' | 'not_found';

/**
 * "I've paid" on the page: an OPEN person becomes 'claimed' with claimedAt = now. Changes `state` in place; the caller saves it.
 * Idempotent: a person already claimed, paid or cancelled is left exactly as they are ('unchanged'), so a second tap changes nothing.
 * A claim is only what the payer says: it is never counted as money in (11.4 asks the person whether it arrived).
 */
export function markClaimed(state: UserState, splitId: string, personRef: string, now: Date): { outcome: ClaimOutcome; split?: SplitBill; person?: SplitPerson } {
  const split = (state.splits ?? []).find((s) => s.id === splitId);
  if (!split) return { outcome: 'not_found' };
  // (Hardening R6, SRV-7: the page route finds the person by their own key first, server/splitRoutes.ts; this helper is past that.)
  const person = personByRef(split, personRef);
  if (!person) return { outcome: 'not_found', split };
  if (person.status !== 'open' || split.cancelledAt) return { outcome: 'unchanged', split, person };
  person.status = 'claimed';
  person.claimedAt = now.toISOString() as IsoTime;
  return { outcome: 'claimed', split, person };
}
