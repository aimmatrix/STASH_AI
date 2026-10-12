/**
 * Analytics policy: the pure rules every event obeys before it reaches PostHog
 * (analytics schema 2, final_design.md §A.1 and §B.5).
 *
 * - Value helpers shared by every emitter: count/amount bands, `currency_iso`,
 *   the calendar-day logging delay, the offline-queue age bucket.
 * - The closed `error_code` vocabulary: `errorCode(err)` classifies any thrown
 *   value WITHOUT sending its text; `purchaseErrorCode()` maps RevenueCat codes.
 * - `sanitizeProps()`: the legacy-event sanitiser (reserved and forbidden keys,
 *   structure, string content). It never throws: on an internal error it returns
 *   `{}` (fails closed).
 * - The in-memory violation sink (`recordPolicyViolation` / `getPolicyViolations`)
 *   that the jest gate reads, and `safeEmit()` for analytics calls sitting on a
 *   product path.
 *
 * Pure: imports only utils/calendarDays. No React, no native module, no PostHog
 * (the same rule as lib/activationFlag.ts), so any suite can import it.
 */

import { calendarDaysBetweenKeys, dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';

// ─── Bands ───────────────────────────────────────────────────────────────────

export type CountBand = '0' | '1' | '2-5' | '6-20' | '21+';

/** Every `*_band` count. NaN, negative and fractions below 1 are '0'. */
export function countBand(n: number): CountBand {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 1) return '0';
  const whole = Math.floor(n);
  if (whole === 1) return '1';
  if (whole <= 5) return '2-5';
  if (whole <= 20) return '6-20';
  return '21+';
}

export type AmountBand = '0' | '<10' | '10-50' | '50-100' | '100-500' | '500+';

/**
 * Money, coarse. Byte-for-byte the logic of `amountBand` in lib/analytics.ts
 * (which re-exports this one): absolute value, so direction travels separately.
 */
export function amountBand(n: number): AmountBand {
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  if (abs < 10) return '<10';
  if (abs < 50) return '10-50';
  if (abs < 100) return '50-100';
  if (abs < 500) return '100-500';
  return '500+';
}

const CURRENCY_SYMBOLS: Record<string, string> = { '£': 'GBP', $: 'USD', '€': 'EUR', '₦': 'NGN' };

/**
 * ISO 4217 code for a stored currency code or symbol. Bands are currency-blind
 * and `transaction_logged.currency` mixes '£' with 'NGN', so every new money
 * band travels with this. Anything that is not a known symbol or three letters
 * is omitted (undefined), never guessed.
 */
export function currencyIso(codeOrSymbol: string | null | undefined): string | undefined {
  if (typeof codeOrSymbol !== 'string') return undefined;
  const v = codeOrSymbol.trim();
  if (!v) return undefined;
  const mapped = CURRENCY_SYMBOLS[v];
  if (mapped) return mapped;
  if (/^[A-Za-z]{3}$/.test(v)) return v.toUpperCase();
  return undefined;
}

// ─── Time buckets ────────────────────────────────────────────────────────────

export type LogDelay = 'same_day' | '1d' | '2_7d' | '8_30d' | '31d_plus' | 'future' | 'unknown';

/**
 * Whole LOCAL calendar days between an expense's day ('YYYY-MM-DD') and `now`.
 * Calendar-day arithmetic (utils/calendarDays), so a 25-hour clock-change day is
 * still one day. Only this bucket leaves the device, never the date.
 */
export function logDelayBucket(expenseDayKey: string | null | undefined, now: Date = new Date()): LogDelay {
  try {
    if (typeof expenseDayKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expenseDayKey)) return 'unknown';
    const todayNum = localDayNumber(now);
    if (!Number.isFinite(todayNum)) return 'unknown';
    const d = calendarDaysBetweenKeys(expenseDayKey, dayKeyFromNumber(todayNum));
    if (Number.isNaN(d)) return 'unknown';
    if (d < 0) return 'future';
    if (d === 0) return 'same_day';
    if (d === 1) return '1d';
    if (d <= 7) return '2_7d';
    if (d <= 30) return '8_30d';
    return '31d_plus';
  } catch {
    return 'unknown';
  }
}

export type QueueAge = 'lt_1m' | '1_10m' | '10_60m' | '1_6h' | '6_24h' | '1_7d' | '7d_plus' | 'unknown';

/** How long a row sat in the offline queue (ms). */
export function queueAgeBucket(ms: number | null | undefined): QueueAge {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return 'unknown';
  if (ms < 60_000) return 'lt_1m';
  if (ms < 600_000) return '1_10m';
  if (ms < 3_600_000) return '10_60m';
  if (ms < 21_600_000) return '1_6h';
  if (ms < 86_400_000) return '6_24h';
  if (ms < 604_800_000) return '1_7d';
  return '7d_plus';
}

// ─── Closed error vocabulary ─────────────────────────────────────────────────

/** final_design.md §A.1: the generic codes, then the expense-domain codes. */
export const ERROR_CODES = [
  // generic
  'network',
  'timeout',
  'offline',
  'auth',
  'permission',
  'not_found',
  'conflict',
  'constraint',
  'rate_limited',
  'pro_required',
  'server',
  'bad_request',
  'cancelled',
  'store_pending',
  'store_not_allowed',
  'store_unavailable',
  'store_already_owned',
  'store_ineligible',
  'store_problem',
  'store_config',
  'push_no_fcm',
  'push_permission',
  'parse',
  'unknown',
  // expense domain (chosen by the caller, lib/expenseJourney.ts classifyExpenseError)
  'image_unreadable',
  'image_too_large',
  'too_many_pages',
  'receipt_unreadable',
  'empty',
  'unparseable',
  'parse_rejected',
  'mic_permission',
  'dictation_unavailable',
  'rpc_account_failed',
  'rpc_wallet_failed',
  'local_storage',
  'save_threw',
  'pending_spends',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

function statusCode(status: number): ErrorCode | null {
  if (status === 400 || status === 422) return 'bad_request';
  if (status === 401) return 'auth';
  if (status === 402) return 'pro_required';
  if (status === 403) return 'permission';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  return null;
}

const PG_CODE_RE = /^(\d{5}|PGRST\d+|\d{2}[0-9A-Z]{3})$/;

function postgresCode(code: string): ErrorCode | null {
  if (code === '23505') return 'conflict';
  if (code.startsWith('23')) return 'constraint';
  if (code.startsWith('22') || code === '42703' || code === '42P01' || code === '42883') return 'bad_request';
  if (code === '42501') return 'permission';
  if (code === 'PGRST301') return 'auth';
  if (code === 'PGRST116') return 'not_found';
  return null;
}

/**
 * supabase.functions.invoke turns every failed fetch into a FunctionsFetchError
 * with one fixed message; the real cause (the fetch's TypeError, or the
 * AbortError of a timeout/abort signal) is its `context`.
 */
function fetchFailureCode(inner: unknown): ErrorCode {
  if (inner && typeof inner === 'object') {
    const i = inner as Record<string, unknown>;
    const innerName = typeof i.name === 'string' ? i.name : '';
    const innerMessage = typeof i.message === 'string' ? i.message : '';
    if (innerName === 'AbortError' || innerName === 'TimeoutError' || /timeout|timed out|abort/i.test(innerMessage)) {
      return 'timeout';
    }
  }
  return 'network';
}

function httpStatusOf(e: Record<string, unknown>): number | undefined {
  const context = e.context;
  const candidates = [
    e.status,
    context && typeof context === 'object' ? (context as Record<string, unknown>).status : undefined,
    e.statusCode,
  ];
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isInteger(c) && c >= 100 && c <= 599) return c;
  }
  return undefined;
}

/**
 * Classify any thrown value into the closed vocabulary. First match wins:
 * HTTP status (also returned as `error_status`) → Postgres code → sentinels and
 * message shape → 'unknown'. Message text is only INSPECTED here; nothing from
 * the input ever appears in the result. Never throws.
 *
 * Beyond the §A.1 list, the shapes the app's AI calls really throw are mapped
 * too (otherwise most scanner/voice/Siri failures would read 'unknown'):
 * FunctionsFetchError → its inner cause (AbortError/timeout → 'timeout', else
 * 'network'); FunctionsRelayError → 'server'; the lib/userFacingError.ts
 * sentinels gemini_v2 throws once the status is gone: SERVICE_UNAVAILABLE and
 * SERVER_CONFIG → 'server', ATLAS_QUOTA → 'rate_limited', NETWORK → 'network'.
 */
export function errorCode(err: unknown): { error_code: ErrorCode; error_status?: number } {
  try {
    if (err === null || err === undefined) return { error_code: 'unknown' };
    const e: Record<string, unknown> =
      typeof err === 'object' || typeof err === 'function' ? (err as Record<string, unknown>) : {};

    const status = httpStatusOf(e);
    const withStatus = (code: ErrorCode) =>
      status === undefined ? { error_code: code } : { error_code: code, error_status: status };
    if (status !== undefined) {
      const fromStatus = statusCode(status);
      if (fromStatus) return { error_code: fromStatus, error_status: status };
    }

    const code = typeof e.code === 'string' ? e.code : '';
    if (code && PG_CODE_RE.test(code)) {
      const fromPg = postgresCode(code);
      if (fromPg) return withStatus(fromPg);
    }

    const message = typeof e.message === 'string' ? e.message : String(err);
    const name = typeof e.name === 'string' ? e.name : '';
    if (code === 'PRO_REQUIRED' || /\bPRO_REQUIRED\b/.test(message)) return withStatus('pro_required');
    if (code === 'RATE_LIMIT' || /\bRATE_LIMIT/.test(message)) return withStatus('rate_limited');
    if (code === 'ATLAS_QUOTA' || /\bATLAS_QUOTA\b/.test(message)) return withStatus('rate_limited');
    if (name === 'FunctionsFetchError') return withStatus(fetchFailureCode(e.context));
    if (
      code === 'GEMINI_TIMEOUT' ||
      name === 'AbortError' ||
      /GEMINI_TIMEOUT|timeout|timed out|AbortError/i.test(message)
    ) {
      return withStatus('timeout');
    }
    if (code === 'AUTH_ERROR' || /\bAUTH_ERROR\b/.test(message)) return withStatus('auth');
    if (
      code === 'SERVICE_UNAVAILABLE' ||
      code === 'SERVER_CONFIG' ||
      name === 'FunctionsRelayError' ||
      /\b(SERVICE_UNAVAILABLE|SERVER_CONFIG)\b/.test(message)
    ) {
      return withStatus('server');
    }
    if (code === 'NETWORK' || /network request failed|failed to fetch|fetch failed|ENOTFOUND|ECONN/i.test(message)) {
      return withStatus('network');
    }
    if (/FirebaseApp|FCM|google-services/i.test(message)) return withStatus('push_no_fcm');
    return withStatus('unknown');
  } catch {
    return { error_code: 'unknown' };
  }
}

/**
 * RevenueCat `PURCHASES_ERROR_CODE` (number or numeric string) → error_code
 * (design/platform.md §4.3). An error object is read through its `code`.
 */
export function purchaseErrorCode(rcCode: unknown): ErrorCode {
  try {
    let raw = rcCode;
    if (raw && typeof raw === 'object') raw = (raw as Record<string, unknown>).code;
    const n =
      typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
    if (!Number.isInteger(n)) return 'unknown';
    switch (n) {
      case 1:
        return 'cancelled';
      case 20:
        return 'store_pending';
      case 3:
        return 'store_not_allowed';
      case 5:
        return 'store_unavailable';
      case 6:
      case 7:
      case 13:
        return 'store_already_owned';
      case 18:
        return 'store_ineligible';
      case 10:
      case 35:
        return 'network';
      case 11:
      case 14:
      case 17:
      case 23:
      case 24:
      case 33:
        return 'store_config';
      case 15:
        return 'conflict';
      case 2:
      case 8:
      case 9:
      case 12:
      case 16:
      case 29:
      case 30:
      case 32:
        return 'store_problem';
      default:
        return 'unknown';
    }
  } catch {
    return 'unknown';
  }
}

// ─── Ids ─────────────────────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A client uuid (`journey_id`, `prompt_id`, `qk`, legacy `checkin_id`). */
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

// ─── Violation sink ──────────────────────────────────────────────────────────

export type PolicyViolation = { event: string; key: string; rule: string };

const SINK_CAP = 500;

type SinkGlobal = {
  __stashAnalyticsPolicyViolations?: PolicyViolation[];
  __stashAnalyticsPolicyLogged?: Set<string>;
};

// On globalThis so every jest module-registry instance (jest.resetModules,
// isolateModules) shares one sink with the setupFilesAfterEnv gate.
function sink(): PolicyViolation[] {
  const g = globalThis as unknown as SinkGlobal;
  if (!Array.isArray(g.__stashAnalyticsPolicyViolations)) g.__stashAnalyticsPolicyViolations = [];
  return g.__stashAnalyticsPolicyViolations;
}

function shouldLogToConsole(): boolean {
  try {
    const dev = typeof __DEV__ !== 'undefined' && __DEV__;
    const jest = typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID;
    return dev && !jest;
  } catch {
    return false;
  }
}

/** Record one dropped/redacted/missing field. Never throws. */
export function recordPolicyViolation(v: PolicyViolation): void {
  try {
    const entry: PolicyViolation = { event: String(v.event), key: String(v.key), rule: String(v.rule) };
    const list = sink();
    list.push(entry);
    while (list.length > SINK_CAP) list.shift();
    if (shouldLogToConsole()) {
      const g = globalThis as unknown as SinkGlobal;
      if (!(g.__stashAnalyticsPolicyLogged instanceof Set)) g.__stashAnalyticsPolicyLogged = new Set();
      const id = `${entry.event}|${entry.key}|${entry.rule}`;
      if (!g.__stashAnalyticsPolicyLogged.has(id)) {
        g.__stashAnalyticsPolicyLogged.add(id);
        console.error('[analytics policy]', entry);
      }
    }
  } catch {
    // The sink is diagnostics only; it must never break the caller.
  }
}

/** A copy of the recorded violations (oldest first, at most 500). */
export function getPolicyViolations(): readonly PolicyViolation[] {
  try {
    return sink().slice();
  } catch {
    return [];
  }
}

/** Empty the sink in place (the shared array stays the same object). */
export function resetPolicyViolations(): void {
  try {
    sink().length = 0;
  } catch {
    // ignore
  }
}

/**
 * Run an analytics call that sits on a product path. A throw is recorded as
 * 'emit_threw' and swallowed, so it can never reach the product's own catch.
 */
export function safeEmit(fn: () => void): void {
  try {
    fn();
  } catch {
    recordPolicyViolation({ event: '(safeEmit)', key: '', rule: 'emit_threw' });
  }
}

// ─── Sanitiser (legacy events; a no-op backstop on canonical ones) ───────────

/**
 * Names only the platform may set (final_design.md §B.1): the app properties,
 * the occurrence-time context, the edit counter and the feature stamp. Every key
 * starting with '$' is reserved as well (see isReservedPropName).
 */
export const RESERVED_PROP_NAMES: readonly string[] = [
  'ota_update_id',
  'ota_embedded',
  'ota_emergency',
  'app_environment',
  'analytics_schema',
  'local_hour',
  'local_dow',
  'utc_offset_min',
  'policy_edits',
  'feature',
  'feature_area',
];

const RESERVED_SET = new Set(RESERVED_PROP_NAMES);

export function isReservedPropName(key: string): boolean {
  return key.startsWith('$') || RESERVED_SET.has(key);
}

/** design/platform.md §3.4 "Forbidden key names (exact)" plus `merchant_hash`. */
export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'merchant',
  'merchant_name',
  'merchant_key',
  'payee',
  'counterparty',
  'description',
  'note',
  'notes',
  'memo',
  'detail',
  'details',
  'comment',
  'query',
  'search',
  'search_query',
  'item',
  'item_query',
  'item_label',
  'prompt',
  'message',
  'text',
  'content',
  'transcript',
  'ocr_text',
  'raw_text',
  'email',
  'phone',
  'address',
  'postcode',
  'name',
  'first_name',
  'last_name',
  'full_name',
  'display_name',
  'username',
  'nickname',
  'title',
  'invite_code',
  'referral_code',
  'join_code',
  'offer_code',
  'token',
  'password',
  'iban',
  'account_number',
  'sort_code',
  'card_number',
  'cvv',
  'amount',
  'price',
  'balance',
  'unclaimed',
  'unclaimed_total',
  'est_monthly_saving',
  'reserved_per_day',
  'required_per_day',
  'target_amount',
  'salary',
  'hourly_rate',
  'merchant_hash',
]);

const CONTACT_KEY_RE = /(email|phone|iban|password|token|card_number|sort_code|account_number)/;
const MONEY_KEY_RE = /(^|_)(amount|price|balance|saving|savings|salary|income)(_|$)/;
const MONEY_KEY_SAFE_SUFFIX_RE = /(_band|_bucket|_pct|_count)$/;

/**
 * Forbidden by pattern, judged on key AND value: contact/credential keys unless
 * the value is a boolean (`has_email: true`); money-word keys carrying a NUMBER
 * unless they are a band/bucket/pct/count (`amount_band`, `filled_amount: true`
 * and `has_price` stay); any `*_hash` string (a reversible merchant hash).
 */
export const FORBIDDEN_KEY_PATTERNS: readonly ((key: string, value: unknown) => boolean)[] = [
  (key, value) => CONTACT_KEY_RE.test(key) && typeof value !== 'boolean',
  (key, value) => MONEY_KEY_RE.test(key) && !MONEY_KEY_SAFE_SUFFIX_RE.test(key) && typeof value === 'number',
  (key, value) => key.endsWith('_hash') && typeof value === 'string',
];

/** Reviewed (event, key) pairs whose values are static and safe. */
export const LEGACY_EXEMPTIONS: readonly { event: string; key: string; why: string }[] = [
  { event: 'credit_health_resource_tapped', key: 'name', why: 'static resource name' },
  { event: 'debt_resource_tapped', key: 'name', why: 'static resource name' },
];

function isExempt(event: string, key: string): boolean {
  return LEGACY_EXEMPTIONS.some((x) => x.event === event && x.key === key);
}

const MAX_STRING = 120;
const MAX_ARRAY = 20;
/**
 * Only this prefix of a string is content-checked. At most 120 chars ever leave
 * the device, so a token straddling the cut is still caught (and redacts the
 * whole value) while anything past the probe is cut off by the truncation
 * anyway. It keeps the regexes cheap on a crafted 100k-char value (a deep-link
 * path), since track() runs this synchronously on product paths.
 */
const CONTENT_PROBE = 512;
// The local part is bounded ({1,64}) only for speed: an unanchored match with a
// longer local part implies one with its last char alone, so what matches is
// unchanged.
const EMAIL_RE = /[^\s@]{1,64}@[^\s@]+\.[^\s@]+/;
const URL_RE = /https?:\/\/|www\.|:\/\//i;
const DIGIT_RUN_RE = /\d(?:[ -]?\d){7,}/;
const JWT_RE = /eyJ[A-Za-z0-9_-]+\./;

function hasSensitiveContent(s: string): boolean {
  return EMAIL_RE.test(s) || URL_RE.test(s) || DIGIT_RUN_RE.test(s) || JWT_RE.test(s);
}

function truncate(s: string): string {
  let out = s.slice(0, MAX_STRING);
  // Never leave half of a surrogate pair (an emoji) at the cut.
  const last = out.charCodeAt(out.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);
  return out;
}

type StringResult = { value: string; rules: string[] };

/** UUIDs pass untouched; PII-shaped content replaces the WHOLE value; then 120 chars. */
function cleanString(s: string): StringResult {
  if (UUID_RE.test(s)) return { value: s, rules: [] };
  const probe = s.length > CONTENT_PROBE ? s.slice(0, CONTENT_PROBE) : s;
  if (hasSensitiveContent(probe)) return { value: '[redacted]', rules: ['redacted_content'] };
  if (s.length > MAX_STRING) return { value: truncate(s), rules: ['truncated'] };
  return { value: s, rules: [] };
}

function isPrimitiveItem(v: unknown): boolean {
  return v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
}

/**
 * Apply final_design.md §B.5 to one event's props, key by key: undefined
 * (dropped silently, on any key: nothing would be sent) → reserved key →
 * exemption → forbidden key/pattern (the key/value patterns judge non-null
 * values only) → nested object → array → non-finite number → string content →
 * truncation. Every dropped, redacted or truncated field adds one edit and one
 * violation. `null` passes through unless the key is reserved or an exact
 * forbidden name. Never throws; an internal error returns `{}` (fails closed).
 */
export function sanitizeProps(
  event: string,
  props: Record<string, unknown> | undefined,
): { props: Record<string, unknown>; edits: number } {
  try {
    if (props === undefined || props === null) return { props: {}, edits: 0 };
    if (typeof props !== 'object' || Array.isArray(props)) throw new Error('props is not an object');

    const out: Record<string, unknown> = {};
    let edits = 0;
    const edit = (key: string, rule: string) => {
      edits += 1;
      recordPolicyViolation({ event, key, rule });
    };

    for (const key of Object.keys(props)) {
      const value = props[key];

      // Builders pass optional props straight through (`{ has_email: p.has_email }`);
      // an absent value sends nothing, so it is never an edit.
      if (value === undefined) continue;
      if (isReservedPropName(key)) {
        edit(key, 'reserved_key');
        continue;
      }
      if (isExempt(event, key)) {
        if (typeof value === 'string' && value.length > MAX_STRING) {
          out[key] = truncate(value);
          edit(key, 'truncated');
        } else {
          out[key] = value;
        }
        continue;
      }
      if (FORBIDDEN_KEYS.has(key) || (value !== null && FORBIDDEN_KEY_PATTERNS.some((matches) => matches(key, value)))) {
        edit(key, 'forbidden_key');
        continue;
      }
      if (value === null || typeof value === 'boolean') {
        out[key] = value;
        continue;
      }
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
          edit(key, 'non_finite');
          continue;
        }
        out[key] = value;
        continue;
      }
      if (typeof value === 'string') {
        const cleaned = cleanString(value);
        out[key] = cleaned.value;
        for (const rule of cleaned.rules) edit(key, rule);
        continue;
      }
      if (Array.isArray(value)) {
        if (value.length > MAX_ARRAY || !value.every(isPrimitiveItem)) {
          edit(key, 'array_dropped');
          continue;
        }
        const items: unknown[] = [];
        for (const item of value) {
          if (typeof item === 'string') {
            const cleaned = cleanString(item);
            items.push(cleaned.value);
            for (const rule of cleaned.rules) edit(key, rule);
          } else {
            items.push(item);
          }
        }
        out[key] = items;
        continue;
      }
      if (typeof value === 'object') {
        // Plain objects, Dates (an exact date), Maps, class instances.
        edit(key, 'nested_dropped');
        continue;
      }
      // function, symbol, bigint: nothing PostHog can carry safely.
      edit(key, 'unsupported_type');
    }
    return { props: out, edits };
  } catch {
    recordPolicyViolation({ event: String(event), key: '', rule: 'sanitizer_error' });
    return { props: {}, edits: 1 };
  }
}
