// Pay requests and the pay profile (owner request, 19 Nov 2026; REQUESTS_ENABLED=1 with SPLIT_ENABLED=1). Pure helpers, no I/O.
//
//   "request £20 from Jay for tickets" -> a PayRequest with its own page /r/<token>: the amount, what for, and how to pay the person
//   "show my pay QR"                   -> the pay profile /p/<token>: how to pay the person, no amount; /p/<token>/qr shows its QR code
//
// Both pages read the person's confirmed payback details LIVE (split/payback.ts currentPayback), exactly like a split page: a change of
// bank details shows on every link already sent, and "forget my bank details" takes them off every page at once.
//
// Lookup follows split/token.ts: an exact match over store.list(). FAIL-SAFE: a malformed, unknown, expired, cancelled, paid or
// duplicated token, a stopped person, or a person with no usable details finds NOTHING, and every route answers with the one dead-link page.
import type { CurrencyCode, IsoTime, Pence, PayProfile, PayRequest, Store, UserState } from '../types';
import { newToken, tokenLive } from '../brain/identity';
import { paymentReference } from '../split/rails';
import { SPLIT_TOKEN_RE } from '../split/token';

const DAY = 24 * 60 * 60 * 1000;
/** A request link works for this many days (the same as a split page). */
export const REQUEST_LINK_DAYS = 60;
export const REQUEST_LINK_TTL_MS = REQUEST_LINK_DAYS * DAY;
/** Open requests kept at most; the oldest open one is cancelled to make room (a person cannot fill the record with links). */
export const REQUESTS_OPEN_MAX = 20;
/** Requests kept in the record at all (closed ones are dropped oldest first beyond this). */
export const REQUESTS_KEPT = 50;
/** The largest amount one request may ask for, in major units (a typo like "request £20000" is checked, not made). */
export const REQUEST_MAX_MAJOR = 10_000;

const base = (publicBaseUrl: string) =>
  String(process.env.SPLIT_LINK_BASE_URL?.trim() || publicBaseUrl || '').replace(/\/+$/, '');

/** 'https://stash.example/r/<token>' (the same public address as split links: SPLIT_LINK_BASE_URL forwards /r/* and /p/* too). */
export function requestLinkFor(publicBaseUrl: string, token: string): string {
  return `${base(publicBaseUrl)}/r/${token}`;
}

/** The pay profile page a payer opens: '.../p/<token>'. The QR code points here. */
export function profileLinkFor(publicBaseUrl: string, token: string): string {
  return `${base(publicBaseUrl)}/p/${token}`;
}

/** The page the person shows on their own phone: the big QR code. '.../p/<token>/qr'. */
export function profileQrLinkFor(publicBaseUrl: string, token: string): string {
  return `${profileLinkFor(publicBaseUrl, token)}/qr`;
}

/** Does this request's page still work? Open or claimed, and under REQUEST_LINK_DAYS old (an unreadable time counts as expired). */
export function requestLive(r: PayRequest, now: Date): boolean {
  return (r.status === 'open' || r.status === 'claimed') && tokenLive(r.tokenAt, REQUEST_LINK_TTL_MS, now);
}

/** The pay profile still works: made, not ended by STOP. (Usable details are checked by the route.) */
export function profileLive(p: PayProfile | undefined): p is PayProfile {
  return !!p && !p.endedAt && SPLIT_TOKEN_RE.test(p.token);
}

/** The request (and whose it is) behind a live token, or undefined. A token found twice finds nothing. */
export function findRequestByToken(store: Pick<Store, 'list'>, token: string, now: Date): { state: UserState; request: PayRequest } | undefined {
  if (typeof token !== 'string' || !SPLIT_TOKEN_RE.test(token)) return undefined;
  let found: { state: UserState; request: PayRequest } | undefined;
  let count = 0;
  for (const state of store.list()) {
    for (const request of state.requests ?? []) {
      if (request.token === token) { count += 1; found = { state, request }; }
    }
  }
  if (count !== 1 || !found || !requestLive(found.request, now)) return undefined;
  return found;
}

/** The person behind a live pay profile token, or undefined. */
export function findProfileByToken(store: Pick<Store, 'list'>, token: string): UserState | undefined {
  if (typeof token !== 'string' || !SPLIT_TOKEN_RE.test(token)) return undefined;
  const hits = store.list().filter((s) => profileLive(s.payProfile) && s.payProfile?.token === token);
  return hits.length === 1 ? hits[0] : undefined;
}

/** The person's pay profile, made now if there is none (or STOP ended the old one). Changes `state`; the caller saves it. */
export function ensureProfile(state: UserState, now: Date): PayProfile {
  if (profileLive(state.payProfile)) return state.payProfile;
  state.payProfile = { token: newToken(), tokenAt: now.toISOString() as IsoTime };
  return state.payProfile;
}

let seq = 0;

/** A reference no split share or request of this person's has. */
function uniqueRequestRef(state: UserState, id: string): string {
  const taken = new Set([
    ...(state.splits ?? []).flatMap((s) => s.people.map((p) => p.ref)),
    ...(state.requests ?? []).map((r) => r.ref),
  ]);
  for (let salt = 0; salt < 50; salt++) {
    const ref = paymentReference(id, `request${salt ? `:${salt}` : ''}`);
    if (!taken.has(ref)) return ref;
  }
  let n = 0;
  while (taken.has(`STASH-${String(n).padStart(4, '0')}`)) n += 1;
  return `STASH-${String(n).padStart(4, '0')}`;
}

/** Makes and keeps a new request. Keeps at most REQUESTS_OPEN_MAX open (the oldest open one is cancelled) and REQUESTS_KEPT in all. */
export function createRequest(
  state: UserState,
  o: { amountMinor: Pence; currency: CurrencyCode; label?: string; fromName?: string; now: Date },
): PayRequest {
  seq = (seq + 1) % 1_000_000;
  const id = `rq_${o.now.getTime().toString(36)}_${seq.toString(36)}`;
  const at = o.now.toISOString() as IsoTime;
  const request: PayRequest = {
    id,
    amountMinor: o.amountMinor,
    currency: o.currency,
    ...(o.label ? { label: o.label } : {}),
    ...(o.fromName ? { fromName: o.fromName } : {}),
    ref: uniqueRequestRef(state, id),
    token: newToken(),
    tokenAt: at,
    status: 'open',
    createdAt: at,
  };
  const list = (state.requests ??= []);
  const open = list.filter((r) => requestLive(r, o.now));
  if (open.length >= REQUESTS_OPEN_MAX) {
    const oldest = open[0];
    oldest.status = 'cancelled';
    oldest.closedAt = at;
  }
  list.push(request);
  while (list.length > REQUESTS_KEPT) {
    const i = list.findIndex((r) => !requestLive(r, o.now));
    if (i < 0) break;
    list.splice(i, 1);
  }
  return request;
}

/** The live requests, newest first. */
export function openRequests(state: UserState, now: Date): PayRequest[] {
  return (state.requests ?? []).filter((r) => requestLive(r, now)).reverse();
}

export type RequestClaim = 'claimed' | 'unchanged';

/** "I've paid" on a request page: an OPEN request becomes 'claimed' (once; a second tap changes nothing). Mutates; the caller saves. */
export function claimRequest(request: PayRequest, now: Date): RequestClaim {
  if (request.status !== 'open') return 'unchanged';
  request.status = 'claimed';
  request.claimedAt = now.toISOString() as IsoTime;
  return 'claimed';
}

/**
 * Production readiness R5-10: the pay profile link ends (the dead-link page), so the next ask makes a NEW one (ensureProfile). For
 * "forget my bank details": details added again later must not bring back the same old /p link (or the QR already shared). Mutates;
 * the caller saves. (The forget handler is brain code: it calls this; see the R5-10 build note.)
 */
export function endPayProfile(state: UserState, now: Date): void {
  if (state.payProfile && !state.payProfile.endedAt) state.payProfile.endedAt = now.toISOString() as IsoTime;
}

/** STOP: every request page and the pay profile end for good (START does not bring them back; a new ask makes new links). */
export function endRequestPages(state: UserState, now: Date): void {
  const at = now.toISOString() as IsoTime;
  for (const r of state.requests ?? []) {
    if (r.status === 'open' || r.status === 'claimed') { r.status = 'cancelled'; r.closedAt = at; }
  }
  if (state.payProfile && !state.payProfile.endedAt) state.payProfile.endedAt = at;
}
