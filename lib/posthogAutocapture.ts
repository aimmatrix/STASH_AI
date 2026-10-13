/**
 * PostHog touch-autocapture options (used by app/_layout.tsx and unit-tested
 * against the real SDK function so config drift is caught).
 */
export const POSTHOG_AUTOCAPTURE_OPTIONS = {
  captureScreens: false,
  captureTouches: true,
  // 'ph-label' names a tap target (static strings only). Never add
  // children / accessibilityLabel / style: they ship merchants and amounts.
  // Never `testID` either: those are test hooks, and dozens are built from ids
  // (`family-add-friend-${user_id}`). Nothing reads attr__testID; ph-label is
  // the analytics vocabulary.
  propsToCapture: ['ph-label'],
  // The provider's own root View carries ph-label='PostHogProvider'; the SDK
  // copies the nearest outer ph-label onto every unlabelled element's tag_name,
  // so on shallow chains every tap would be named 'PostHogProvider'.
  ignoreLabels: ['PostHogProvider'],
};

/**
 * Raw URLs on SDK lifecycle events ('Application Opened' carries the launch
 * deep link as `url`) can hold tokens / invite codes. Drop them before send.
 * Only touches `Application *` events and never throws.
 */
export function scrubLifecycleUrls<T extends { event?: string; properties?: Record<string, unknown> } | null>(
  event: T,
): T {
  try {
    if (!event || typeof event.event !== 'string' || !event.event.startsWith('Application ')) return event;
    const props = event.properties;
    if (!props || typeof props !== 'object') return event;
    const next = { ...props };
    delete next.url;
    delete next.$deeplink;
    delete next.referring_application;
    return { ...event, properties: next };
  } catch {
    return event;
  }
}
