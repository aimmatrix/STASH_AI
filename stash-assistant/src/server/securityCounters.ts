// Security run S5.4: watching for trouble, with no new service. Counters in memory and operator log lines only.
//
// SECURITY_WATCH_ENABLED=1 only (exactly '1'). Unset: nothing is counted, no line is written and /api/health is exactly as before.
//
// What is watched (each line is fixed words and counts, never a value: no address, token, number, user id or person):
//   - failed Face ID (passkey) checks across all people in the hour, above PASSKEY_ALERT_PER_HOUR      (server/verifyRoutes.ts)
//   - dead or unknown token hits from one address in the hour, above DEAD_TOKEN_ALERT_PER_ADDRESS (the page limiters' own threshold:
//     someone guessing links)                                                                     (server/verifyRoutes.ts, splitRoutes.ts;
//                                                                                                  linkRoutes.ts: see the S5 report)
//   - webhook signature failures (Twilio, LoopMessage, Stripe) in the hour, above WEBHOOK_SIG_ALERT_PER_HOUR      (server/routes.ts)
//   - a dormant number that fails to verify more than DORMANT_FAIL_ALERT times      (noteDormantVerifyFailure, for the S4.5 dormant code)
//   - a payment to someone new refused because of a scam-shaped message or a scam's own name (4 Dec 2026, second pass: the FIRST one in
//     the hour writes the line: someone may be on the phone to a scammer now)                (brain/sendMoneyTurn.ts, noteScamPaymentRefused)
//   - a number's first text on a second app (5 Dec 2026, SECOND_APP_NOTICE_ENABLED=1: the first in the hour writes the line)
//                                                                                              (brain/secondApp.ts, noteSecondAppFirstText)
// Each kind writes at most ONE line per hour (the dormant kind: one line per number, once), so a flood never floods the log.
//
// /api/health shows `security`: the counts for the current hour and the number of alerts since start. Plain counts: nothing about a
// person, no address, nothing that grows with the number of people.
//
// FAIL-SAFE: watching never changes an answer. A counter that cannot count (bad input) counts nothing and throws nothing. Memory is
// bounded: per-address and per-number tables are trimmed at MAX_WATCHED_KEYS (the oldest go first).
import { createHash } from 'node:crypto';
import { addressKey } from './rateLimit';

type Env = Record<string, string | undefined>;

const HOUR = 60 * 60 * 1000;

/** The switch: exactly '1' turns the watching on. */
export const SECURITY_WATCH_ENV = 'SECURITY_WATCH_ENABLED';
export function securityWatchOn(env: Env = process.env): boolean {
  return env[SECURITY_WATCH_ENV] === '1';
}

/** Owner question: failed Face ID checks across everyone in one hour before the operator line. Env PASSKEY_ALERT_PER_HOUR overrides. */
export const PASSKEY_ALERT_PER_HOUR_DEFAULT = 20;
/** Owner question: failed verify attempts on one dormant number before the operator line. Env DORMANT_FAIL_ALERT overrides. */
export const DORMANT_FAIL_ALERT_DEFAULT = 5;
/** Owner question: webhook signature failures in one hour before the operator line (no env: a fixed default). */
export const WEBHOOK_SIG_ALERT_PER_HOUR = 20;
/**
 * Dead or unknown token hits from one address in one hour before the operator line. The same number as the page limiters' threshold
 * (server/splitRoutes.ts SPLIT_PAGE_PER_IP.limit and server/verifyRoutes.ts VERIFY_PAGE_PER_IP.limit, 30; a test keeps them in step):
 * the limiter turns a burst away per minute, this notices the same address coming back across the hour.
 */
export const DEAD_TOKEN_ALERT_PER_ADDRESS = 30;
/** The most addresses / numbers remembered at once. */
export const MAX_WATCHED_KEYS = 10_000;

/** The operator lines: fixed words, one count each, never a value. */
export const WATCH_LINES = {
  passkey: (limit: number) => `security: more than ${limit} failed Face ID checks across all people in the last hour`,
  deadToken: (limit: number) => `security: one address hit more than ${limit} dead or unknown links in the last hour (someone may be guessing links)`,
  webhook: (limit: number) => `security: more than ${limit} webhook requests with a bad signature in the last hour`,
  dormant: (limit: number) => `security: a dormant number failed to verify more than ${limit} times`,
  scamPayment: () => 'security: a payment to someone new was refused after a scam-shaped message (someone may be being scammed right now)',
  secondApp: () => 'security: a number texted Stash on a second app for the first time (the person was told on their first app)',
} as const;

/** A whole number from 1 to 100000, else the default (FAIL-SAFE: a typo never turns an alert off or makes it fire on every event). */
function limitFrom(raw: string | undefined, fallback: number): number {
  const v = raw?.trim();
  if (!v || !/^\d{1,6}$/.test(v)) return fallback;
  const n = Number(v);
  return n >= 1 && n <= 100_000 ? n : fallback;
}

export function passkeyAlertPerHour(env: Env = process.env): number {
  return limitFrom(env.PASSKEY_ALERT_PER_HOUR, PASSKEY_ALERT_PER_HOUR_DEFAULT);
}
export function dormantFailAlert(env: Env = process.env): number {
  return limitFrom(env.DORMANT_FAIL_ALERT, DORMANT_FAIL_ALERT_DEFAULT);
}

/** What /api/health shows (SECURITY_WATCH_ENABLED=1 only). Counts for the current hour, and alerts written since start. */
export interface SecurityCounts {
  failedFaceIdChecksThisHour: number;
  deadLinkHitsThisHour: number;
  badWebhookSignaturesThisHour: number;
  dormantVerifyFailuresThisHour: number;
  /** 4 Dec 2026, second pass: messages with a scam's shape, and payments to someone new refused because of one. */
  scamShapedMessagesThisHour: number;
  scamPaymentsRefusedThisHour: number;
  /** 5 Dec 2026: numbers whose first text on a second app came in (SECOND_APP_NOTICE_ENABLED=1). */
  secondAppFirstTextsThisHour: number;
  alertsSinceStart: number;
}

export interface SecurityCounters {
  readonly on: boolean;
  /** One failed Face ID (passkey) check, anyone's. */
  passkeyFailed(): void;
  /** One hit on a dead, used, expired or unknown token, from this address (kept in memory only, never logged or shown). */
  deadToken(address: string): void;
  /** One webhook request whose signature did not check out (a provider configured, the signature wrong or missing). */
  webhookSignatureFailed(): void;
  /** One failed verify on a dormant number. `key` names the number or person (opaque: never logged or shown). */
  dormantVerifyFailed(key: string): void;
  /** One message with a scam's shape (brain/scamGuard.ts). A count only. */
  scamShaped(): void;
  /** One payment to someone new refused by the scam hold or a scam's own name. The first in the hour writes the operator line. */
  scamPaymentRefused(): void;
  /** One number's first text on a second app (brain/secondApp.ts). The first in the hour writes the operator line. */
  secondAppFirstText(): void;
  counts(): SecurityCounts;
}

export interface SecurityCountersOptions {
  env?: Env;
  /** Wall-clock milliseconds (tests pass a fake). Default Date.now. */
  now?: () => number;
  /** Where the operator lines go. */
  log?: (line: string) => void;
}

/** A count that starts again every hour (a fixed window from its first event). */
function hourly(now: () => number) {
  let start = -Infinity;
  let n = 0;
  const roll = () => { const t = now(); if (!(t - start < HOUR)) { start = t; n = 0; } };
  return {
    add(): number { roll(); n += 1; return n; },
    value(): number { const t = now(); return t - start < HOUR ? n : 0; },
  };
}

/** Bounded map of key -> count (per-address in a window, or per-number overall). */
function keyed(now: () => number, windowMs: number | null) {
  const map = new Map<string, { n: number; start: number }>();
  return {
    add(key: string): number {
      const t = now();
      const cur = map.get(key);
      const fresh = !cur || (windowMs !== null && !(t - cur.start < windowMs));
      const next = fresh ? { n: 1, start: t } : { n: cur.n + 1, start: cur.start };
      map.delete(key); // re-inserted last: the map's order is oldest-touched first
      map.set(key, next);
      while (map.size > MAX_WATCHED_KEYS) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
      return next.n;
    },
  };
}

export function createSecurityCounters(o: SecurityCountersOptions = {}): SecurityCounters {
  const env = o.env ?? (process.env as Env);
  const on = securityWatchOn(env);
  const now = o.now ?? Date.now;
  const log = o.log ?? (() => {});
  const passkeyLimit = passkeyAlertPerHour(env);
  const dormantLimit = dormantFailAlert(env);

  const passkey = hourly(now);
  const dead = hourly(now);
  const webhook = hourly(now);
  const dormant = hourly(now);
  const scamShape = hourly(now);
  const scamRefused = hourly(now);
  const secondApp = hourly(now);
  const deadByAddress = keyed(now, HOUR);
  const dormantByKey = keyed(now, null);
  /** Last line per kind: at most one an hour. */
  const lastLine = new Map<string, number>();
  let alerts = 0;

  const alert = (kind: string, line: string, oncePerHour: boolean): void => {
    const t = now();
    if (oncePerHour) {
      const last = lastLine.get(kind);
      if (last !== undefined && t - last < HOUR) return;
      lastLine.set(kind, t);
    }
    alerts += 1;
    try { log(line); } catch { /* a log sink that throws never breaks a request */ }
  };

  return {
    on,
    passkeyFailed() {
      if (!on) return;
      if (passkey.add() > passkeyLimit) alert('passkey', WATCH_LINES.passkey(passkeyLimit), true);
    },
    deadToken(address) {
      if (!on || typeof address !== 'string') return;
      dead.add();
      if (deadByAddress.add(addressKey(address)) > DEAD_TOKEN_ALERT_PER_ADDRESS) alert('deadToken', WATCH_LINES.deadToken(DEAD_TOKEN_ALERT_PER_ADDRESS), true);
    },
    webhookSignatureFailed() {
      if (!on) return;
      if (webhook.add() > WEBHOOK_SIG_ALERT_PER_HOUR) alert('webhook', WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR), true);
    },
    dormantVerifyFailed(key) {
      if (!on || typeof key !== 'string' || key === '') return;
      dormant.add();
      // Exactly once per number: the line is written the moment it passes the limit, not on every failure after.
      if (dormantByKey.add(key) === dormantLimit + 1) alert('dormant', WATCH_LINES.dormant(dormantLimit), false);
    },
    scamShaped() {
      if (!on) return;
      scamShape.add();
    },
    scamPaymentRefused() {
      if (!on) return;
      scamRefused.add();
      alert('scamPayment', WATCH_LINES.scamPayment(), true);
    },
    secondAppFirstText() {
      if (!on) return;
      secondApp.add();
      alert('secondApp', WATCH_LINES.secondApp(), true);
    },
    counts: () => ({
      failedFaceIdChecksThisHour: passkey.value(),
      deadLinkHitsThisHour: dead.value(),
      badWebhookSignaturesThisHour: webhook.value(),
      dormantVerifyFailuresThisHour: dormant.value(),
      scamShapedMessagesThisHour: scamShape.value(),
      scamPaymentsRefusedThisHour: scamRefused.value(),
      secondAppFirstTextsThisHour: secondApp.value(),
      alertsSinceStart: alerts,
    }),
  };
}

// ---- the one set the running server uses -----------------------------------------------------------------------------------------
// The page routes (verify, split, link) are registered from more than one place, so they reach the server's counters through here.
// buildServer (server/routes.ts) installs its own, with its log and clock. Before that (a route registered on its own in a test), a set
// made from process.env is used: off unless SECURITY_WATCH_ENABLED=1 there.
let current: SecurityCounters | null = null;

/** The counters in use. */
export function securityCounters(): SecurityCounters {
  if (!current) current = createSecurityCounters();
  return current;
}

/** Makes `c` the counters in use (buildServer). */
export function useSecurityCounters(c: SecurityCounters): void {
  current = c;
}

/**
 * For the dormant-number code (S4.5): call once for every failed verify on a dormant number. `key` names the number or the person
 * (opaque: kept in memory only, never logged or shown). Off unless SECURITY_WATCH_ENABLED=1.
 */
export function noteDormantVerifyFailure(key: string): void {
  securityCounters().dormantVerifyFailed(key);
}

/** The key a person is counted under for the dormant watch: a one-way hash of their user id (never a phone, never the id itself). */
export function watchKeyOf(userId: string): string {
  return createHash('sha256').update(`stash-watch/dormant/${userId}`).digest('hex').slice(0, 32);
}

/** 4 Dec 2026, second pass: a message with a scam's shape came in (brain/router.ts). A count only. Off unless SECURITY_WATCH_ENABLED=1. */
export function noteScamShaped(): void {
  securityCounters().scamShaped();
}

/** The same pass: a payment to someone new was refused because of one (brain/sendMoneyTurn.ts). Off unless SECURITY_WATCH_ENABLED=1. */
export function noteScamPaymentRefused(): void {
  securityCounters().scamPaymentRefused();
}

/** 5 Dec 2026: a number's first text on a second app came in (brain/secondApp.ts). Off unless SECURITY_WATCH_ENABLED=1. */
export function noteSecondAppFirstText(): void {
  securityCounters().secondAppFirstText();
}
