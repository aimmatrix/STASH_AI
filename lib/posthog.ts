import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';

// Configuration loaded from app.config.js extras via expo-constants.
// Environment variables (POSTHOG_PROJECT_TOKEN, POSTHOG_HOST) are read at
// build time in app.config.js and embedded via Constants.expoConfig.extra.
const apiKey = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;

const isPostHogConfigured = !!(apiKey && apiKey.length > 0);

if (__DEV__ && !isPostHogConfigured) {
  console.warn(
    '[PostHog] Project token not configured. Set POSTHOG_PROJECT_TOKEN in .env to enable analytics.'
  );
}

/**
 * PostHog client instance for Stash AI (Expo).
 *
 * Required peer dependencies already present:
 *   expo-file-system, expo-application, expo-device, expo-localization
 *
 * @see https://posthog.com/docs/libraries/react-native
 */
export const posthog = new PostHog(apiKey || 'placeholder_key', {
  host,
  disabled: !isPostHogConfigured,
  captureAppLifecycleEvents: true,
  flushAt: 20,
  flushInterval: 10000,
  maxBatchSize: 100,
  maxQueueSize: 1000,
  preloadFeatureFlags: true,
  requestTimeout: 10000,
  fetchRetryCount: 3,
  fetchRetryDelay: 3000,
});

export const isPostHogEnabled = isPostHogConfigured;
