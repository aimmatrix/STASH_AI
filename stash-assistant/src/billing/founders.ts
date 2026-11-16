// Founders, the beta and the launch date (task 8.3).
//
// A FOUNDER is someone who paid for early access on the waitlist (matched EXACTLY by phone against the early-access buyers file, which the
// running server refreshes from Stripe, server/foundersRefresh.ts, and scripts/early-access-buyers.ts writes by hand; refunded buyers are
// not in it), or someone who paid before subscriptions were tracked (`paidAt` set and
// no subscription record: OWNER ASSUMPTION, they are treated as founders too).
//
// LAUNCH_DATE (env, an ISO day such as 2027-01-15) starts the clock. OWNER ASSUMPTION B: "3 months" = three CALENDAR months from it.
//   unset          the beta: founders are free and their clock has not started (no date is ever named to them).
//   set            founders are free until the local day FOUNDER_FREE_MONTHS calendar months after it (`founderEndDay`). That day is
//                  the free period's last day: the end-of-free-period flow runs like the free week's (brain/trial.ts): the notice the
//                  day before, the pay link that day, the follow-up the day after, updates stop the day after that. All of it goes
//                  through the daily rule like any other trial message.
//
// SAFE DIRECTION (give this weight): never charge or cut off a founder early. So:
//  - a LAUNCH_DATE that is not a real ISO day counts as UNSET (the beta goes on: nobody's clock starts on a typo);
//  - a day the target month does not have (31 Jan + 3 months) moves LATER, to the first day of the next month, never earlier;
//  - a buyers file that cannot be read keeps the last list that could (founders are never dropped by a read error);
//  - matching is exact after normalisation (E.164 phone, lower-cased trimmed email): never a partial match, so a stranger is never
//    taken for a founder. By phone only: FOUNDER_MATCH_BY_EMAIL is false (an email is never verified; the owner's decision of 11 Nov 2026).
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { IsoDay, Profile } from '../types';
import { localAt, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { normaliseEmail, normalisePhone } from '../store/store';
import { readSideFile } from '../store/sealedFile';

export type FounderEnv = Record<string, string | undefined>;
export type FounderProfile = Pick<Profile, 'paidAt' | 'subscription'> & Partial<Pick<Profile, 'phone' | 'email' | 'country' | 'currency' | 'tz'>>;

/**
 * May a founder be matched by EMAIL? No: OWNER DECISION of 11 Nov 2026, founders are matched by PHONE ONLY (phone works better and is
 * safer). Assumption F had said "by phone or email", but Stash never verifies an email: anyone who knows a founder's address could sign
 * up their own phone with it and get founder access (and learn the address is on the waitlist). A phone is proven the moment its owner
 * texts Stash from it. This one constant governs everything (admission at sign-up and inbound, isFounder, accessOf, the free-period end).
 */
export const FOUNDER_MATCH_BY_EMAIL = false;

/** OWNER ASSUMPTION B: how many calendar months after LAUNCH_DATE a founder stays free. */
export const FOUNDER_FREE_MONTHS = 3;
/** The zone the launch day is read in for `betaOpen` (the company's own; a person's free period uses their own zone). */
export const LAUNCH_ZONE = 'Europe/London';
/** Where the buyers CSV lives (gitignored): written by the server's own refresh and by scripts/early-access-buyers.ts. EARLY_ACCESS_BUYERS_FILE overrides it. */
export const BUYERS_FILE_DEFAULT = fileURLToPath(new URL('../../data/early-access-buyers.csv', import.meta.url));
/** How often the buyers file is looked at again (its modification time), so a refreshed list is picked up without a restart. */
export const BUYERS_RECHECK_MS = 60_000;

/** LAUNCH_DATE as an ISO day, or null when it is unset or not a real day (FAIL-SAFE: the beta goes on). */
export function launchDate(env: FounderEnv = process.env): IsoDay | null {
  const raw = env.LAUNCH_DATE?.trim();
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : null;
}

/**
 * `day` plus `months` calendar months. A day the target month does not have rolls FORWARD to the first day of the month after
 * (2027-01-31 + 1 = 2027-03-01): later, never earlier, so a founder is never charged a day early.
 */
export function addCalendarMonths(day: IsoDay, months: number): IsoDay {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  if (d > lastDay) return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), d)).toISOString().slice(0, 10);
}

/** The founders' last free day (FOUNDER_FREE_MONTHS calendar months after LAUNCH_DATE), or null in the beta (clock not started). */
export function founderEndDay(env: FounderEnv = process.env): IsoDay | null {
  const launch = launchDate(env);
  return launch ? addCalendarMonths(launch, FOUNDER_FREE_MONTHS) : null;
}

/** Is the beta still on? True when LAUNCH_DATE is unset (or not a real day) or has not begun yet (London time). For task 8.2. */
export function betaOpen(now: Date, env: FounderEnv = process.env): boolean {
  const launch = launchDate(env);
  return !launch || now.getTime() < localAt(launch, '00:00', LAUNCH_ZONE).getTime();
}

// ---- the buyers list ------------------------------------------------------------------------------------------------

export interface FounderList { phones: ReadonlySet<string>; emails: ReadonlySet<string> }
const EMPTY: FounderList = { phones: new Set(), emails: new Set() };

/** E.164 or nothing: '+44 7700 900123' -> '+447700900123'; anything that is not a full international number -> null (never matched). */
export function founderPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = normalisePhone(String(raw).trim());
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}

/** A list from buyer rows (phone and/or email each); rows with neither usable value add nothing. */
export function founderListFrom(rows: { phone?: string | null; email?: string | null }[]): FounderList {
  const phones = new Set<string>();
  const emails = new Set<string>();
  for (const r of rows) {
    const p = founderPhone(r.phone);
    const e = normaliseEmail(r.email);
    if (p) phones.add(p);
    if (e) emails.add(e);
  }
  return { phones, emails };
}

/** One CSV line into fields ("quoted, with ""escapes"""). */
function csvFields(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

/** The buyers CSV (server/earlyAccessBuyers.ts toCsv: refunded buyers are already left out) as a founder list, read by its header. */
export function parseBuyersCsv(text: string): FounderList {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return EMPTY;
  const head = csvFields(lines[0]).map((h) => h.trim().toLowerCase());
  const pi = head.indexOf('phone');
  const ei = head.indexOf('email');
  if (pi < 0 && ei < 0) return EMPTY;
  return founderListFrom(lines.slice(1).map((l) => {
    const f = csvFields(l);
    return { phone: pi >= 0 ? f[pi] : null, email: ei >= 0 ? f[ei] : null };
  }));
}

let fixed: FounderList | null = null;
let cache: { path: string; mtimeMs: number; checkedAt: number; list: FounderList } | null = null;

/** Sets the list outright (tests, or an operator tool); null goes back to reading the file. */
export function setFounderList(list: FounderList | null): void {
  fixed = list;
  cache = null;
}

/**
 * The current founder list: the buyers file, re-read when it changes (looked at once a BUYERS_RECHECK_MS). No file = nobody from the
 * waitlist yet. A file that cannot be read or parsed keeps the last list that could be (FAIL-SAFE: a founder is never dropped by an error).
 */
export function founderList(env: FounderEnv = process.env, nowMs: number = Date.now()): FounderList {
  if (fixed) return fixed;
  const path = env.EARLY_ACCESS_BUYERS_FILE?.trim() || BUYERS_FILE_DEFAULT;
  if (cache && cache.path === path && nowMs - cache.checkedAt < BUYERS_RECHECK_MS) return cache.list;
  let mtimeMs: number;
  try {
    mtimeMs = statSync(path).mtimeMs;
  } catch (err) {
    const missing = (err as NodeJS.ErrnoException)?.code === 'ENOENT';
    const list = missing ? EMPTY : cache?.path === path ? cache.list : EMPTY;
    cache = { path, mtimeMs: -1, checkedAt: nowMs, list };
    return list;
  }
  if (cache && cache.path === path && cache.mtimeMs === mtimeMs) { cache.checkedAt = nowMs; return cache.list; }
  try {
    // Security run S3.4: the file may be sealed with STORE_KEY (SEAL_SIDE_FILES=1, store/sealedFile.ts); a plain one reads as before. A
    // sealed one that cannot be opened is an unreadable file here: the last list that could be read is kept (a founder is never dropped).
    const list = parseBuyersCsv(readSideFile(path, env));
    cache = { path, mtimeMs, checkedAt: nowMs, list };
    return list;
  } catch {
    const list = cache?.path === path ? cache.list : EMPTY;
    cache = { path, mtimeMs: cache?.mtimeMs ?? -1, checkedAt: nowMs, list };
    return list;
  }
}

// ---- who is a founder, and until when -------------------------------------------------------------------------------

/** Paid before subscriptions were tracked: `paidAt` and no subscription record (an `incomplete` one counts as none). */
export function paidAtOnly(profile: Pick<Profile, 'paidAt' | 'subscription'>): boolean {
  const sub = profile.subscription;
  return Boolean(profile.paidAt) && (!sub || sub.status === 'incomplete');
}

/**
 * Is this person a founder? A paid-waitlist buyer by exact phone (or email, only when FOUNDER_MATCH_BY_EMAIL), or someone with `paidAt`
 * only. For task 8.2 as well. `byEmail` exists for tests of the switch; nothing else passes it.
 */
export function isFounder(profile: FounderProfile, list: FounderList = founderList(), byEmail: boolean = FOUNDER_MATCH_BY_EMAIL): boolean {
  if (paidAtOnly(profile)) return true;
  const phone = founderPhone(profile.phone);
  if (phone && list.phones.has(phone)) return true;
  if (!byEmail) return false;
  const email = normaliseEmail(profile.email);
  return email !== null && list.emails.has(email);
}

/** Is a founder still inside their free period now? (In the beta always; with a launch date, before their local end day.) */
export function founderFreeNow(profile: FounderProfile, now: Date, env: FounderEnv = process.env, list?: FounderList): boolean {
  if (!isFounder(profile, list ?? founderList(env))) return false;
  const end = founderEndDay(env);
  if (!end) return true;
  return toLocalIsoDay(now, timeZoneFor({ phone: profile.phone ?? '', country: profile.country, currency: profile.currency, tz: profile.tz })) < end;
}

/**
 * What a founder's FIRST message may promise (brain/linking.ts, copy/linking.ts intro): undefined = say the normal free-week line (not a
 * founder, or a founder whose own free week ends on or after the founder end, so "7 days free" is the true promise for them);
 * `{ endDay: null }` = a founder in the beta (no end date exists yet, so none is named); `{ endDay }` = their last free day.
 * FAIL-SAFE: a date is only named when it is the launch-date end and it is LATER than their own free week's last day, so the first
 * message never promises less than they get and never names a day before their access really ends.
 */
export function founderIntro(
  profile: FounderProfile & Partial<Pick<Profile, 'trialEndsAt'>>, env: FounderEnv = process.env, list?: FounderList,
): { endDay: IsoDay | null } | undefined {
  if (!isFounder(profile, list ?? founderList(env))) return undefined;
  const end = founderEndDay(env);
  if (!end) return { endDay: null };
  const own = profile.trialEndsAt ? new Date(profile.trialEndsAt) : null;
  if (!own || !Number.isFinite(own.getTime())) return { endDay: end };
  const ownDay = toLocalIsoDay(own, timeZoneFor({ phone: profile.phone ?? '', country: profile.country, currency: profile.currency, tz: profile.tz }));
  return end > ownDay ? { endDay: end } : undefined;
}

/**
 * A founder's free-period end as a trial end instant (12:00 local on the end day, the same shape brain/trial.ts reads), or null in the beta.
 * Undefined for someone who is not a founder.
 */
export function founderTrialEnd(profile: FounderProfile, env: FounderEnv = process.env, list?: FounderList): string | null | undefined {
  if (!isFounder(profile, list ?? founderList(env))) return undefined;
  const end = founderEndDay(env);
  if (!end) return null;
  return localAt(end, '12:00', timeZoneFor({ phone: profile.phone ?? '', country: profile.country, currency: profile.currency, tz: profile.tz })).toISOString();
}
