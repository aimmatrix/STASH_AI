// What surfaced the paywall, as sent on paywall_viewed and every conversion event.
//
// Required at the type level (ProPaywallModal's `trigger` prop and
// useProStatus().openPaywall's argument): in the 30 days to 10 Oct 2026, 12 of 26
// paywall_viewed events had no trigger, so the funnel could not say which prompt
// earns a purchase. The value is a short stable key ('atlas_limit', 'bank_linking',
// a Pro feature key, or the screen a paywall sits behind) - never user content.

export type PaywallTrigger = string;

/** Sent when a caller bypasses the type (a cast, a JS call) so the gap is visible in PostHog, not a silent null. */
export const UNSPECIFIED_PAYWALL_TRIGGER = 'unspecified';

export function paywallTriggerOrUnspecified(trigger: string | null | undefined): PaywallTrigger {
  const t = typeof trigger === 'string' ? trigger.trim() : '';
  return t || UNSPECIFIED_PAYWALL_TRIGGER;
}
