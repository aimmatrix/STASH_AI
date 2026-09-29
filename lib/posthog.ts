import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';
import { scrubLifecycleUrls } from './posthogAutocapture';

const apiKey = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;

const isPostHogConfigured = !!(apiKey && apiKey.length > 0);

if (__DEV__ && !isPostHogConfigured) {
  console.warn(
    '[PostHog] Project token not configured. Set POSTHOG_PROJECT_TOKEN in .env to enable analytics.'
  );
}

// Build 1.0.0(1) crashed on iPad (iOS 26.3.1) in Hermes at launch. The
// constructor is module-load-time: any throw crashes the app before React
// mounts. Keep options minimal and wrap construction in a try/catch with a
// no-op fallback so analytics failure can never take the app down.
function createClient(): PostHog {
  return new PostHog(apiKey || 'placeholder_key', {
    host,
    disabled: !isPostHogConfigured,
    flushAt: 20,
    flushInterval: 10000,
    maxBatchSize: 100,
    maxQueueSize: 1000,
    requestTimeout: 10000,
    fetchRetryCount: 3,
    fetchRetryDelay: 3000,
    // Application Opened ships the launch deep link as `url`; strip it.
    before_send: (event) => scrubLifecycleUrls(event),
  });
}

function createNoopClient(): PostHog {
  const noop = () => {};
  const asyncNoop = async () => {};
  return {
    identify: noop,
    capture: noop,
    screen: noop,
    setPersonProperties: () => {},
    alias: noop,
    register: noop,
    reset: noop,
    flush: asyncNoop,
    shutdown: asyncNoop,
    getFeatureFlag: () => undefined,
    isFeatureEnabled: () => false,
    reloadFeatureFlags: asyncNoop,
    optIn: noop,
    optOut: noop,
    group: noop,
    groupIdentify: noop,
  } as unknown as PostHog;
}

let client: PostHog;
try {
  client = createClient();
} catch (err) {
  if (__DEV__) console.error('[PostHog] init failed, using no-op client', err);
  client = createNoopClient();
}

export const posthog = client;
export const isPostHogEnabled = isPostHogConfigured;
