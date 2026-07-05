/**
 * Dependency-free home for the activation flag's AsyncStorage key.
 *
 * markActivatedOnce() in lib/analytics.ts stamps this key (ISO timestamp) on
 * the user's first genuine value moment. It lives here — not in analytics.ts —
 * so consumers like lib/notificationService.ts can read the key without
 * importing analytics, whose posthog-react-native import pulls native modules
 * that crash jest suites lacking an analytics mock.
 */
export const ACTIVATED_FLAG_KEY = 'analytics:activated_v1';
