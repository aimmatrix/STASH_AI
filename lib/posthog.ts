import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';
import { BEFORE_SEND, bindClient, buildAppProperties } from './analyticsContext';
import { startAnalyticsHealth } from './analyticsHealth';

const apiKey = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;

const isPostHogConfigured = !!(apiKey && apiKey.length > 0);

if (__DEV__ && !isPostHogConfigured) {
  console.warn(
    '[PostHog] Project token not configured. Set POSTHOG_PROJECT_TOKEN in .env to enable analytics.'
  );
}

/**
 * The project lives in PostHog EU; the SDK's own default host is US. A code
 * constant, not an env var (a new .env key is the 17–18 Sep crash class).
 */
const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

type PostHogOptions = NonNullable<ConstructorParameters<typeof PostHog>[1]>;

// Build 1.0.0(1) crashed on iPad (iOS 26.3.1) in Hermes at launch. The
// constructor is module-load-time: any throw crashes the app before React
// mounts. Keep options minimal and wrap construction in a try/catch with a
// no-op fallback so analytics failure can never take the app down.
function createClient(): PostHog {
  return new PostHog(apiKey || 'placeholder_key', {
    host: host || DEFAULT_POSTHOG_HOST,
    disabled: !isPostHogConfigured,
    flushAt: 20,
    flushInterval: 10000,
    maxBatchSize: 100,
    maxQueueSize: 1000,
    requestTimeout: 10000,
    fetchRetryCount: 3,
    fetchRetryDelay: 3000,
    // Static per-process context on every message (OS, OTA, environment,
    // schema): a superset of the SDK's own app properties.
    customAppProperties: buildAppProperties,
    // Application Opened ships the launch deep link as `url` (stripped), then
    // autocapture backpressure, the privacy backstop and the event's local
    // time (lib/analyticsContext.ts).
    before_send: BEFORE_SEND as unknown as PostHogOptions['before_send'],
  });
}

/**
 * The fallback when the real client cannot be built. PostHogProvider calls
 * `debug()` in an effect and `autocapture()` on every touch end, so a missing
 * member is a TypeError inside the root ErrorBoundary (the app's error screen).
 * Every member the app or the provider calls is listed with the right return
 * shape; anything else is a no-op function, and `then` is undefined so the
 * client is never mistaken for a promise.
 */
function createNoopClient(): PostHog {
  const noop = () => undefined;
  const resolved = () => Promise.resolve();
  const members: Record<string, unknown> = {
    debug: noop,
    autocapture: noop,
    capture: noop,
    screen: noop,
    identify: noop,
    register: noop,
    unregister: noop,
    reset: noop,
    setPersonProperties: noop,
    alias: noop,
    group: noop,
    groupIdentify: noop,
    optIn: noop,
    optOut: noop,
    setPersistedProperty: noop,
    reloadFeatureFlags: noop,
    flush: resolved,
    shutdown: resolved,
    ready: resolved,
    getDistinctId: () => '',
    getSessionId: () => '',
    getPersistedProperty: () => undefined,
    getFeatureFlag: () => undefined,
    isFeatureEnabled: () => false,
    on: () => () => {},
    optedOut: true,
  };
  return new Proxy(members, {
    get(target, prop) {
      if (prop === 'then') return undefined;
      if (typeof prop !== 'string') return undefined;
      return Object.prototype.hasOwnProperty.call(target, prop) ? target[prop] : noop;
    },
  }) as unknown as PostHog;
}

let client: PostHog;
try {
  client = createClient();
  try {
    bindClient(client as unknown as Parameters<typeof bindClient>[0]);
    startAnalyticsHealth(client as unknown as Parameters<typeof startAnalyticsHealth>[0]);
  } catch {
    // Health counting is optional; the client itself is fine.
  }
} catch (err) {
  if (__DEV__) console.error('[PostHog] init failed, using no-op client', err);
  client = createNoopClient();
}

export const posthog = client;
export const isPostHogEnabled = isPostHogConfigured;
