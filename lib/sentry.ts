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

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    // Performance tracing is off: on this user base the transaction volume
    // only ate the free-tier quota that crash events need. beforeSendTransaction
    // below stays in place so re-enabling this never ships unscrubbed spans.
    tracesSampleRate: 0,
    environment: __DEV__ ? 'development' : 'production',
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
    beforeSend(event: any) {
      try {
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
      } catch {
        return null; // fail closed — a scrubbing failure must not leak an unscrubbed event
      }
    },
    // Performance/transaction envelopes flow through a SEPARATE hook — beforeSend
    // never runs on them. With tracesSampleRate > 0, sampled spans carry raw
    // http.url attributes (incl. query strings), so scrub them here too.
    beforeSendTransaction(event: any) {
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
        return null; // fail closed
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
