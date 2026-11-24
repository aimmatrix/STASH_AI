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

/**
 * Makes and keeps a new request. Keeps at most REQUESTS_OPEN_MAX open (the oldest open one is cancelled) and REQUESTS_KEPT in all.
 * `group` (GROUP_REQUEST_ENABLED=1): a group link, with the head count when one was said (`expected`, 2 to 50).
 */
export function createRequest(
  state: UserState,
  o: { amountMinor: Pence; currency: CurrencyCode; label?: string; fromName?: string; group?: boolean; expected?: number; roster?: string[]; now: Date },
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
    ...(o.group ? { group: true as const, ...(o.expected ? { expected: o.expected } : {}) } : {}),
    ...(o.group && o.roster ? (() => { const roster = cleanRoster(o.roster); return roster.length ? { roster } : {}; })() : {}),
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

// ---- group links (owner request, 23 Nov 2026; GROUP_REQUEST_ENABLED=1) ---------------------------------------------------------------

/** A head count said with a group link: 2 to 50 people. */
export const GROUP_EXPECTED_MIN = 2;
export const GROUP_EXPECTED_MAX = 50;
/** Names one group link takes with no head count said. */
export const GROUP_PAYERS_DEFAULT = 30;
/** Names one group link takes at most (a head count of 50, plus GROUP_PAYERS_SPARE). */
export const GROUP_PAYERS_MAX = 55;
/** A list with a head count takes this many more names than the count (a late joiner, a "Jay S"), up to GROUP_PAYERS_MAX. */
export const GROUP_PAYERS_SPARE = 5;
/** The longest payer name, in characters (the page's maxlength). */
export const PAYER_NAME_MAX = 24;

/** The most names this group link takes: the head count plus GROUP_PAYERS_SPARE, else GROUP_PAYERS_DEFAULT; never above GROUP_PAYERS_MAX. */
export function groupCap(r: Pick<PayRequest, 'expected'>): number {
  const n = r.expected && Number.isSafeInteger(r.expected) && r.expected > 0 ? r.expected + GROUP_PAYERS_SPARE : GROUP_PAYERS_DEFAULT;
  return Math.min(n, GROUP_PAYERS_MAX);
}

/**
 * A payer's first name as typed on the page, cleaned, or null. FAIL-SAFE (another person's text): trimmed, spaces collapsed, curly
 * apostrophes made plain; then only letters (any language, with their accents: Zoë, Siân), spaces, hyphens and apostrophes, starting
 * with a letter, 1 to PAYER_NAME_MAX characters. Anything else (a tag, a link, a figure, an emoji) is refused whole, never trimmed to fit.
 */
export function cleanPayerName(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const s = raw.normalize('NFC').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
  if (!s || [...s].length > PAYER_NAME_MAX) return null;
  // (A combining mark is part of the letter before it in some scripts: kept, never first.)
  return /^\p{L}[\p{L}\p{M}' -]*$/u.test(s) ? s : null;
}

/** A pasted list's names as a group link keeps them: each cleaned as a payer's name, a repeat dropped, at most GROUP_EXPECTED_MAX. */
export function cleanRoster(names: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of names) {
    const name = cleanPayerName(raw);
    if (name && !out.some((n) => samePayer(n, name))) out.push(name);
    if (out.length >= GROUP_EXPECTED_MAX) break;
  }
  return out;
}

/** The roster name a payer is ("husam" is "Husam"), or undefined. */
export function rosterName(r: Pick<PayRequest, 'roster'>, name: string): string | undefined {
  return (r.roster ?? []).find((n) => samePayer(n, name));
}

/** The same first name, any case ("jay" is "Jay"). */
export const samePayer = (a: string, b: string): boolean =>
  a.normalize('NFC').toLocaleLowerCase('en-GB') === b.normalize('NFC').toLocaleLowerCase('en-GB');

export type PayerAdd = 'added' | 'duplicate' | 'full';

/** "I've paid" with a name on a group link: added once, in order. The same name again, or a full list, changes nothing. Mutates. */
export function addPayer(request: PayRequest, name: string, now: Date): PayerAdd {
  const list = (request.payers ??= []);
  if (list.some((p) => samePayer(p.name, name))) return 'duplicate';
  if (list.length >= groupCap(request)) return 'full';
  list.push({ name, at: now.toISOString() as IsoTime });
  return 'added';
}

/** Takes a name off a group link ("take Jay off football"). True when it was there. Mutates. */
export function removePayer(request: PayRequest, name: string): boolean {
  const list = request.payers ?? [];
  const i = list.findIndex((p) => samePayer(p.name, name));
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}

/** The live group links, newest first. */
export function liveGroups(state: UserState, now: Date): PayRequest[] {
  return openRequests(state, now).filter((r) => r.group === true);
}

export type RequestClaim = 'claimed' | 'unchanged';

/**
 * "I've paid" on a request page: an OPEN request becomes 'claimed' (once; a second tap changes nothing). Mutates; the caller saves.
 * A group link is never claimed (its payers are added by addPayer).
 */
export function claimRequest(request: PayRequest, now: Date): RequestClaim {
  if (request.status !== 'open' || request.group) return 'unchanged';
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
