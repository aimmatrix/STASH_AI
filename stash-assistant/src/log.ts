// What may be written to a log (Phase 3, task 3.3). One place, used by every log call in src/.
//
// A log line never carries: a secret or key, a link / pay / re-link token, a provider credential, a full phone number, an
// email, a message body or a model reply, or a bank description or amount. Error lines say WHAT failed (the error's name, a
// code or an HTTP status) and, only for a few plain words from our own code, the message. A provider's message can echo the
// request it rejected (Stripe's does), so it is never printed.
//
// FAIL-SAFE: when it is unclear whether a value is sensitive, it is masked. A line is never dropped for being unsafe; it is
// printed in its safe form, so an operator still sees that something failed.
//
// LOG CALL TABLE (every console.* and every `log`/`deps.log`/`onWarn` call in src/; update it with any new one)
//   server/index.ts       start-up lines (providers, clock, ports, simulator on/off)        names and on/off only; CLOCK_MODE and
//                                                                                          LLM_PROVIDERS values go through safeEcho
//   server/index.ts       `log` sink                                                       createLogSinks: every line redacted; the
//                                                                                          guard.log FILE only with SIMULATOR=1
//   brain/llm.ts          LLM_PROVIDERS warnings                                           safeEcho names, never the raw value
//   brain/router.ts       guard rejected a reply                                           safe line to `log`; the reply text only
//                                                                                          to `deps.guardLog` (demo, SIMULATOR=1)
//   transport/index.ts    send ok / failed / held / suppressed                              masked user id, kind, a short failure code
//   bank/state.ts         credential not stored                                             masked user id, provider, fixed words
//   bank/sync.ts          sync failed / consent ended / accounts unread / OPERATOR lines    masked user id, provider, status numbers
//   brain/linking.ts      categorise counts                                                masked user id, counts
//   scheduler/*.ts        tick failed                                                      masked user id, error name
//   server/routes.ts      server error, stripe, webhook failed, rate limit, delivery failed error name / code, no ids from the caller
//   server/linkRoutes.ts  link/relink failed, stripe, background failed                    provider + status, error name
//   billing/stripeEvents.ts  one line per subscription event                                the event type (a plain word), a masked user
//                                                                                          id, a fixed outcome phrase; never a Stripe id,
//                                                                                          amount, token or Stripe's own text
//   brain/billingText.ts  CANCEL / BILLING: the portal could not be opened                 error name + HTTP status words (stripeWhy)
//   server/waitlist.ts, store/store.ts  onWarn                                              a file path only
//   scripts/demo.ts       one line per demo persona; guard.log (rejected demo replies)      synthetic personas only (simulator artefact)
//   scripts/*.ts          owner CLI tools (report to the terminal, not a log)               not server logs
export const MASK = '•••';

/** `+447700900123` -> `+44•••123`. Anything that is not clearly a phone number is masked whole. */
export function maskPhone(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : '';
  const digits = s.replace(/\D/g, '');
  if (digits.length < 4) return MASK;
  const head = s.startsWith('+') ? `+${digits.slice(0, 2)}` : '';
  return `${head}${MASK}${digits.slice(-3)}`;
}

/**
 * A user id for a log. Ids made before task 3.2 were built from the phone number (`u_447700900123`): those count as a phone
 * number and are masked. A random id (`u_` + 22 characters) is not personal and stays, so an operator can follow one account.
 */
export function maskUserId(id: unknown): string {
  if (typeof id !== 'string') return MASK;
  const legacy = /^u_\+?(\d{6,})$/.exec(id);
  if (legacy) return `u_${MASK}${legacy[1].slice(-3)}`;
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : MASK;
}

const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const CODE = /^[A-Za-z0-9_.-]{1,30}$/;

/** A message short and plain enough to print: a few words of letters, spaces and light punctuation, nothing that looks like data. */
const PLAIN_MESSAGE = /^[A-Za-z][A-Za-z .,'-]{0,59}$/;

/**
 * What to log about a thrown value where a person's text may be in flight (a webhook, a link page, a payment): its name, and its
 * code or HTTP status when it has a plain one. Never its message.
 * (An error class that does not set `name` is "Error": its constructor's name is used, so a StripeError says so.)
 */
export function errorName(err: unknown): string {
  if (!(err instanceof Error)) return 'a non-error was thrown';
  const named = err.name && err.name !== 'Error' ? err.name : err.constructor?.name;
  const name = typeof named === 'string' && NAME.test(named) ? named : 'Error';
  const e = err as { code?: unknown; status?: unknown };
  const code = typeof e.code === 'string' && CODE.test(e.code) ? e.code : typeof e.code === 'number' && Number.isFinite(e.code) ? String(e.code) : '';
  const status = typeof e.status === 'number' && Number.isInteger(e.status) ? String(e.status) : '';
  const extra = [code && `code ${code}`, status && `status ${status}`].filter(Boolean).join(', ');
  return extra ? `${name} (${extra})` : name;
}

/**
 * errorName plus the message, ONLY when the message is a few plain words ("send failed") and the error is not a third party's (an
 * error class with `thirdParty = true`, like Stripe's, carries text the provider wrote, which can echo what was sent). A message with
 * a digit, a colon, quoted data or an address in it is not printed. For background work (the scheduler tick, a queued send), where
 * the message is our own code's.
 */
export function safeError(err: unknown): string {
  const base = errorName(err);
  if (!(err instanceof Error) || (err as { thirdParty?: unknown }).thirdParty === true) return base;
  const message = err.message.replace(/\s+/g, ' ').trim();
  return PLAIN_MESSAGE.test(message) && redactLine(message) === message ? `${base}: ${message}` : base;
}

// ---- redaction: the last line of defence, applied to every line the server sink writes ----------------------------
const LEGACY_ID = /\bu_\+?\d{6,}\b/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const PHONE_PLUS = /\+\d[\d ()\-.]{5,}\d/g;
const LONG_DIGITS = /(?<![\d.])\d{9,15}(?![\d.])/g;
const URL_TOKEN = /(\/(?:link|pay)\/)[A-Za-z0-9_-]{8,}/g;
const KEY_LIKE = /\b(?:sk|rk|pk|whsec|cs)_(?:test_|live_)?[A-Za-z0-9]{4,}\b/g;
const AUTH_HEADER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi;

/** A line with every phone number, legacy id, email, link token, key and auth header masked. */
export function redactLine(line: string): string {
  return line
    .replace(LEGACY_ID, (m) => maskUserId(m))
    .replace(EMAIL, '[email]')
    .replace(URL_TOKEN, `$1[token]`)
    .replace(AUTH_HEADER, '$1 [hidden]')
    .replace(KEY_LIKE, '[key]')
    .replace(PHONE_PLUS, (m) => maskPhone(m))
    .replace(LONG_DIGITS, (m) => maskPhone(m));
}

/** An authored message (our own words, never a provider's or a user's) made safe to print: redacted, one line, short. */
export function safeText(text: string, max = 120): string {
  const one = redactLine(String(text)).replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

// ---- echoing a setting back to the operator -------------------------------------------------------------------------
const SEPARATORS = /([,;|\s]+)/;
const TOKEN_MAX = 20;
const TOKEN_LIMIT = 6;
export const UNRECOGNISED = 'an unrecognised value';

/**
 * Whether a piece of a setting could be a plain name (`claude`, `real`) and is safe to show. A key is also made of letters, digits,
 * `-` and `_`, so a piece that is long, has a long digit run, starts like a key, or mixes letters with digits at length is withheld.
 */
export function looksLikeName(token: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(token) || token.length > TOKEN_MAX) return false;
  if (/\d{4,}/.test(token)) return false;
  if (/^(sk|pk|rk|key|aiza|bearer|whsec|xox|ghp|eyj)[-_]?/i.test(token) && token.length > 3) return false;
  if (token.length >= 10 && /\d/.test(token) && /[A-Za-z]/.test(token)) return false;
  return true;
}

/**
 * A setting's value for a warning. Each comma / semicolon / space separated piece is shown only if it looks like a plain name
 * (at most 20 characters); any other piece becomes "an unrecognised value" and is NOT echoed, not even its first characters. Only
 * a few pieces are shown. So a key pasted into the wrong variable never reaches a log.
 */
export function safeEcho(value: string): string {
  const parts = value.replace(/\s+/g, ' ').trim().split(SEPARATORS);
  let shown = 0;
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 1) { out += shown <= TOKEN_LIMIT ? part.replace(/\s+/g, ' ') : ''; continue; }
    if (part === '') continue;
    shown++;
    if (shown > TOKEN_LIMIT) continue;
    out += looksLikeName(part) ? part : UNRECOGNISED;
  }
  return shown > TOKEN_LIMIT ? `${out.replace(/[,;|\s]+$/, '')}…` : out;
}

// ---- the server's log sinks --------------------------------------------------------------------------------------
export interface GuardEntry { at: string; userId: string; reason: string; reply: string }

/**
 * The part of a guard reason that says WHICH rule fired, without the text it fired on ("number not in context: £999" ->
 * "number not in context"). The detail can be part of a model's reply.
 */
export function guardRuleOf(reason: string): string {
  const head = reason.split(':')[0].replace(/\s+/g, ' ').trim();
  return safeText(head, 60);
}

/**
 * The two places the server writes to.
 *  - `log`: every ordinary line, redacted, to `out` (stdout) with a time; with SIMULATOR=1 also appended to the guard.log file.
 *  - `guardLog`: a rejected model reply. A safe line (masked user, which rule) always goes to `log`; the reply text itself is
 *    written ONLY to the file and ONLY with SIMULATOR=1. A live server never stores a user's text or a model's reply in a log.
 */
export function createLogSinks(o: {
  simulator: boolean;
  now: () => Date;
  out: (line: string) => void;
  appendFile?: (line: string) => void;
}): { log: (line: string) => void; guardLog: (e: GuardEntry) => void } {
  const stamp = () => o.now().toISOString();
  const file = (line: string) => {
    try { o.appendFile?.(`${stamp()} ${line}\n`); } catch { /* logging must never break a request */ }
  };
  const log = (line: string) => {
    const safe = redactLine(line);
    try { o.out(`${stamp()} ${safe}`); } catch { /* same */ }
    if (o.simulator) file(safe);
  };
  const guardLog = (e: GuardEntry) => {
    log(`guard rejected a reply for ${maskUserId(e.userId)}: ${guardRuleOf(e.reason)}`);
    if (o.simulator) file(`${e.at} ${e.userId} ${e.reason} :: ${e.reply}`);
  };
  return { log, guardLog };
}
