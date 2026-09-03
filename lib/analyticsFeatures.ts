/**
 * Feature registry helpers for PostHog usage monitoring.
 *
 * The data lives in lib/analyticsFeatures.json (plain JSON so the PostHog
 * setup script can read it without a TS toolchain). Every custom event and
 * every screen route resolves to ONE feature, and every feature to ONE area.
 * `track()` / `screen()` in lib/analytics.ts stamp `feature` + `feature_area`
 * on the way out, so "unique users by feature" is a single PostHog breakdown.
 *
 * Adding an event: add it to Analytics in lib/analytics.ts AND to `events`
 * here. Adding a screen: add a prefix rule to `screens`. The jest guard
 * (__tests__/analyticsFeatures.test.ts) fails the build if either is missed.
 */

import registry from './analyticsFeatures.json';

export type FeatureId = keyof typeof registry.features;
export type FeatureArea = keyof typeof registry.areas;

const EVENT_TO_FEATURE = registry.events as Record<string, FeatureId>;
const FEATURE_TO_AREA = registry.features as Record<FeatureId, FeatureArea>;

// Longest prefix wins so `/goals/new` beats `/goals` and `/join-goal`
// beats `/join`. Sorted once at module load.
// Wrapped so a malformed registry (bad merge, partial checkout) degrades to
// `other` instead of throwing at module init, before any try/catch exists.
const SCREEN_RULES: Array<[string, FeatureId]> = (() => {
  try {
    return [...(registry.screens as Array<[string, FeatureId]>)].sort((a, b) => b[0].length - a[0].length);
  } catch {
    return [];
  }
})();

export const FEATURE_IDS = Object.keys(registry.features ?? {}) as FeatureId[];
export const FEATURE_AREAS = Object.keys(registry.areas ?? {}) as FeatureArea[];

export function featureForEvent(event: string): FeatureId {
  return EVENT_TO_FEATURE[event] ?? 'other';
}

/**
 * Resolve an Expo Router pathname (as returned by usePathname — group segments
 * like `(tabs)` are already stripped) to a feature. Rules ending in `-` or `/`
 * are open prefixes (`/plaid-` matches `/plaid-connect`); every other rule
 * must match the whole segment (`/join` matches `/join/abc` but not `/join-goal`,
 * which has its own longer rule). Root `/` is exact-only.
 */
export function featureForScreen(pathname: string | null | undefined): FeatureId {
  if (!pathname) return 'other';
  for (const [prefix, feature] of SCREEN_RULES) {
    if (prefix === '/') {
      if (pathname === '/') return feature;
      continue;
    }
    if (pathname === prefix) return feature;
    if (!pathname.startsWith(prefix)) continue;
    const open = prefix.endsWith('-') || prefix.endsWith('/');
    if (open || pathname.charAt(prefix.length) === '/') return feature;
  }
  return 'other';
}

export function areaForFeature(feature: FeatureId): FeatureArea {
  return FEATURE_TO_AREA[feature] ?? 'other';
}

/** Props stamped on every custom event. */
export function featureProps(event: string): { feature: FeatureId; feature_area: FeatureArea } {
  const feature = featureForEvent(event);
  return { feature, feature_area: areaForFeature(feature) };
}

/** Props stamped on every `$screen` event. */
export function screenFeatureProps(pathname: string | null | undefined): {
  feature: FeatureId;
  feature_area: FeatureArea;
} {
  const feature = featureForScreen(pathname);
  return { feature, feature_area: areaForFeature(feature) };
}
