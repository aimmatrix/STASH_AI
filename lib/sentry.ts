// Sentry bootstrap.
//
// index.js imports this for its side effect before importing Expo Router.
// A named import in _layout can be deferred by Metro's inlineRequires and
// cannot guarantee initialization before other modules. Keep imports here to
// Sentry only so application dependencies cannot throw before init.
import * as Sentry from '@sentry/react-native';

// Initialize Sentry for crash reporting (no-op if DSN is empty)
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

// Redact token/PII-shaped substrings before anything reaches Sentry. Covers
// JWTs, Bearer tokens, OAuth token/code query params, provider API keys, and
// email addresses — this is a finance app, so auth and bank-flow strings must
// never leave the device in a crash report.
const SENTRY_REDACTORS: { re: RegExp; sub: string }[] = [
  { re: /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, sub: '[redacted-jwt]' },
  { re: /Bearer\s+[A-Za-z0-9._-]+/gi, sub: 'Bearer [redacted]' },
  // Token-shaped keys in EITHER `key=value` (query) OR `"key":"value"` (JSON)
  // form, quoted or not — catches opaque (non-JWT) refresh tokens too. Bare
  // `code`/`token` are deliberately excluded: they over-match benign diagnostics
  // like `status code=500` / `retry token=3`. Specific token keys are covered.
  { re: /\b(access_token|refresh_token|id_token|api[_-]?key|client_secret|password)"?\s*[=:]\s*"?[^&\s"']+/gi, sub: '$1=[redacted]' },
  { re: /AIza[0-9A-Za-z_-]{35}/g, sub: '[redacted-key]' },
  { re: /sk-[A-Za-z0-9]{20,}/g, sub: '[redacted-key]' },
  { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, sub: '[redacted-email]' },
];

function sentryRedact(text: unknown): string | undefined {
  if (typeof text !== 'string') return undefined;
  let out = text;
  for (const { re, sub } of SENTRY_REDACTORS) out = out.replace(re, sub);
  return out;
}

// Drop everything after the path so OAuth callback URLs (?code=, #access_token=)
// never ride along in a breadcrumb, request URL, or span attribute.
function sentryStripUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const cut = url.split(/[?#]/)[0];
  return sentryRedact(cut) ?? cut;
}

// context/NetworkContext.tsx HEADs `<supabase>/rest/v1/` (no table, no apikey,
// so Supabase answers 401 and the probe counts that as "reachable") every second
// for ~3s after each foreground. That is by design, but each probe leaves an
// xhr + http breadcrumb that crowd real ones out of the 100-entry buffer and
// read like auth failures. Only the bare REST root is matched: supabase-js
// always hits a table or rpc path, so real API breadcrumbs are never dropped.
const REST_ROOT_URL = /^https?:\/\/[^/?#]+\/rest\/v1\/?$/i;

export function isConnectivityProbeBreadcrumb(breadcrumb: any): boolean {
  const data = breadcrumb?.data;
  const url = data?.url;
  if (typeof url !== 'string' || !REST_ROOT_URL.test(url.split(/[?#]/)[0])) return false;
  // The native http breadcrumb carries no method; the JS xhr/fetch ones do.
  const method = data?.method;
  return method === undefined || (typeof method === 'string' && method.toUpperCase() === 'HEAD');
}

// Strip URL/query fields off a request object in place (shared by error + txn).
function sentryScrubRequest(request: any): void {
  if (!request) return;
  if (request.url) request.url = sentryStripUrl(request.url) ?? request.url;
  delete request.query_string;
  delete request.headers; // Authorization / Cookie
  delete request.cookies;
  delete request.data;
}

// Simulator and emulator builds run the same Release bundle as the App Store build, so
// `!__DEV__` alone reports them as `production`: 66 of the 74 events in the 14 days to
// 10 Oct 2026 were the developer's iOS simulator, tagged production. Sentry's native
// device context says which they are (`contexts.device.simulator`), and it is attached
// before beforeSend runs, so the environment is corrected there. Alerts and "new issue"
// rules that filter on environment:production then only see real devices.
export const SENTRY_ENV_PRODUCTION = 'production';
export const SENTRY_ENV_DEVELOPMENT = 'development';
export const SENTRY_ENV_SIMULATOR = 'simulator';

export function isSimulatorEvent(event: any): boolean {
  try {
    return event?.contexts?.device?.simulator === true;
  } catch {
    return false;
  }
}

/** Re-label a simulator/emulator event so it never counts as production. Never throws. */
export function tagSimulatorEnvironment(event: any): void {
  try {
    if (event && isSimulatorEvent(event) && event.environment !== SENTRY_ENV_DEVELOPMENT) {
      event.environment = SENTRY_ENV_SIMULATOR;
    }
  } catch {
    // Labelling must never be the reason an event is lost.
  }
}

// Scrub a captured error event in place: message, request, exception text and breadcrumb
// text/URLs. THROWS if the event is malformed; sentryBeforeSend decides what to do then.
export function scrubSentryEvent(event: any): any {
  if (event?.message) event.message = sentryRedact(event.message) ?? event.message;
  sentryScrubRequest(event?.request);
  for (const ex of Array.isArray(event?.exception?.values) ? event.exception.values : []) {
    if (ex?.value) ex.value = sentryRedact(ex.value) ?? ex.value;
  }
  for (const bc of Array.isArray(event?.breadcrumbs) ? event.breadcrumbs : []) {
    if (bc?.message) bc.message = sentryRedact(bc.message) ?? bc.message;
    if (bc?.data?.url) bc.data.url = sentryStripUrl(bc.data.url) ?? bc.data.url;
  }
  return event;
}

const SCRUB_FAILED_MESSAGE = '[event content dropped: scrubber failed]';
const SAFE_CONTEXT_FIELDS: Record<string, string[]> = {
  device: ['family', 'model', 'model_id', 'simulator', 'arch', 'brand', 'manufacturer'],
  os: ['name', 'version'],
  app: ['app_version', 'app_build', 'app_identifier'],
};
const MAX_SAFE_FRAMES = 60;
const MAX_SAFE_TEXT = 200;

function safe<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function safeText(value: unknown): string | undefined {
  return typeof value === 'string' ? (sentryRedact(value) ?? value).slice(0, MAX_SAFE_TEXT) : undefined;
}

/**
 * What survives when scrubbing an event THREW: a brand-new event built only from fields that
 * cannot carry user content: release, environment, level, device/OS/app context, the exception
 * TYPE and stack frames (file, function, line), and string tags. Messages, exception values,
 * breadcrumbs, request, user and extra are all left behind. Before this, a throwing scrubber
 * dropped the whole event: 38 launch-crash events on 16-20 Sep 2026 were lost that way, at
 * exactly the moment the crash needed diagnosing. Never throws and never returns null.
 */
export function sentryMetadataOnlyEvent(event: any): any {
  const out: any = { message: SCRUB_FAILED_MESSAGE, tags: { scrub_failed: 'true' } };
  for (const key of ['event_id', 'timestamp', 'platform', 'level', 'release', 'dist', 'environment', 'fingerprint']) {
    const value = safe(() => event?.[key]);
    if (value !== undefined && (typeof value === 'string' || typeof value === 'number' || Array.isArray(value))) {
      out[key] = Array.isArray(value) ? value.filter((v) => typeof v === 'string').slice(0, 10) : value;
    }
  }
  const tags = safe(() => event?.tags);
  if (tags && typeof tags === 'object') {
    for (const k of safe(() => Object.keys(tags)) ?? []) {
      const v = safe(() => safeText((tags as Record<string, unknown>)[k]));
      if (v !== undefined) out.tags[k.slice(0, 32)] = v;
    }
  }
  const contexts: Record<string, Record<string, unknown>> = {};
  for (const [name, fields] of Object.entries(SAFE_CONTEXT_FIELDS)) {
    const ctx = safe(() => event?.contexts?.[name]);
    if (!ctx || typeof ctx !== 'object') continue;
    const kept: Record<string, unknown> = {};
    for (const f of fields) {
      const v = safe(() => (ctx as Record<string, unknown>)[f]);
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') kept[f] = typeof v === 'string' ? v.slice(0, MAX_SAFE_TEXT) : v;
    }
    contexts[name] = kept;
  }
  out.contexts = contexts;
  const values = safe(() => event?.exception?.values);
  if (Array.isArray(values)) {
    out.exception = {
      values: values.slice(0, 5).map((ex: any) => {
        const frames = safe(() => ex?.stacktrace?.frames);
        return {
          type: safe(() => safeText(ex?.type)) ?? 'Error',
          // `value` is deliberately NOT carried: it is the free text that held the secrets.
          mechanism: safe(() => (ex?.mechanism ? { type: safeText(ex.mechanism.type), handled: ex.mechanism.handled === true } : undefined)),
          stacktrace: Array.isArray(frames)
            ? {
              frames: frames.slice(-MAX_SAFE_FRAMES).map((f: any) => ({
                filename: safe(() => sentryStripUrl(f?.filename)),
                function: safe(() => safeText(f?.function)),
                lineno: safe(() => (typeof f?.lineno === 'number' ? f.lineno : undefined)),
                colno: safe(() => (typeof f?.colno === 'number' ? f.colno : undefined)),
                in_app: safe(() => f?.in_app === true),
              })),
            }
            : undefined,
        };
      }),
    };
  }
  return out;
}

/** Sentry's beforeSend: scrub, and if scrubbing throws keep the event as metadata only. */
export function sentryBeforeSend(event: any): any {
  tagSimulatorEnvironment(event);
  try {
    return scrubSentryEvent(event);
  } catch {
    try {
      const kept = sentryMetadataOnlyEvent(event);
      tagSimulatorEnvironment(kept);
      return kept;
    } catch {
      // Last resort: a bare marker is still better than silence about a crash.
      return { message: SCRUB_FAILED_MESSAGE, level: 'error', tags: { scrub_failed: 'true' } };
    }
  }
}

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    // Performance tracing is off: on this user base the transaction volume
    // only ate the free-tier quota that crash events need. beforeSendTransaction
    // below stays in place so re-enabling this never ships unscrubbed spans.
    tracesSampleRate: 0,
    environment: __DEV__ ? SENTRY_ENV_DEVELOPMENT : SENTRY_ENV_PRODUCTION,
    enabled: !__DEV__,
    sendDefaultPii: false,
    beforeBreadcrumb(breadcrumb: any) {
      try {
        // Console breadcrumbs capture app console.warn/error text (auth + bank
        // flow messages) — drop them wholesale.
        if (breadcrumb?.category === 'console') return null;
        if (isConnectivityProbeBreadcrumb(breadcrumb)) return null;
        if (breadcrumb?.message) breadcrumb.message = sentryRedact(breadcrumb.message) ?? breadcrumb.message;
        if (breadcrumb?.data?.url) breadcrumb.data.url = sentryStripUrl(breadcrumb.data.url) ?? breadcrumb.data.url;
        return breadcrumb;
      } catch {
        return null; // fail closed — drop the breadcrumb rather than send it unscrubbed
      }
    },
    beforeSend: sentryBeforeSend,
    // Performance/transaction envelopes flow through a SEPARATE hook — beforeSend
    // never runs on them. With tracesSampleRate > 0, sampled spans carry raw
    // http.url attributes (incl. query strings), so scrub them here too.
    beforeSendTransaction(event: any) {
      tagSimulatorEnvironment(event);
      try {
        sentryScrubRequest(event?.request);
        for (const span of Array.isArray(event?.spans) ? event.spans : []) {
          if (typeof span?.description === 'string') span.description = sentryStripUrl(span.description) ?? span.description;
          const d = span?.data;
          if (d) for (const k of ['http.url', 'url', 'http.query', 'http.fragment']) {
            if (typeof d[k] === 'string') d[k] = sentryStripUrl(d[k]) ?? d[k];
          }
        }
        const traceData = event?.contexts?.trace?.data;
        if (traceData) for (const k of ['http.url', 'url']) {
          if (typeof traceData[k] === 'string') traceData[k] = sentryStripUrl(traceData[k]) ?? traceData[k];
        }
        return event;
      } catch {
        // Fail closed. Unlike an error, a dropped transaction carries no crash to diagnose,
        // and tracing is off (tracesSampleRate: 0) so this is not expected to run at all.
        return null;
      }
    },
  });
}

/** How long a dying path will wait for the envelope to leave the device. */
const FLUSH_TIMEOUT_MS = 2000;

/**
 * Report a fatal error and wait (bounded) for the envelope to leave the device.
 *
 * `captureException` only queues the event; a crash-on-launch can kill the
 * process before the queue drains, which is how the 2026-09-17 launch crash
 * ended up captured nowhere. Callers on a dying path should await this.
 */
export async function captureFatal(
  err: unknown,
  extra?: Record<string, unknown>,
): Promise<void> {
  if (!SENTRY_DSN) return;
  try {
    Sentry.captureException(err, extra ? { extra } : undefined);
    // The React Native wrapper's flush() takes no timeout and waits on the
    // transport queue, so bound it here: a dying process must never hang on
    // the reporting path.
    await Promise.race([
      Sentry.flush(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FLUSH_TIMEOUT_MS)),
    ]);
  } catch {
    // Reporting must never be the thing that crashes the app.
  }
}
