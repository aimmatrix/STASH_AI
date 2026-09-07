/**
 * The (deliberately short) list of PostHog events that are also worth sending to
 * AppsFlyer, and how each maps onto an AppsFlyer event name + values.
 *
 * WHY A MAP AND NOT CALLS AT EACH SITE
 * ------------------------------------
 * Every product event already flows through track() in lib/analytics.ts. Adding
 * an AppsFlyer call at each conversion site would mean four-plus places to keep
 * in step; mirroring inside track() means one. Adding a channel event later is a
 * single entry here, and nothing at the call site changes.
 *
 * WHAT BELONGS HERE
 * -----------------
 * Only events an acquisition channel is optimised or reported against. AppsFlyer
 * is not a second product-analytics warehouse — PostHog is, and it stays the one
 * that gets the long tail. Standard `af_*` names are used wherever a real
 * standard event exists, because Meta/TikTok/Google map those automatically;
 * custom names only where none does.
 *
 * NOT HERE: subscription_started. Its AppsFlyer counterpart carries real revenue,
 * which track() never sees (PostHog is deliberately kept price-free — RevenueCat
 * is the revenue source of truth). It is sent explicitly from
 * Analytics.subscriptionStarted instead, as `af_subscribe` for the recurring
 * plans and `af_purchase` for the one-time Lifetime product (2026-09-07) —
 * a non-consumable has no renewal, so af_subscribe would teach every channel
 * to model an LTV that never arrives.
 */

type Props = Record<string, unknown> | undefined;

type Mapping = {
  eventName: string;
  values?: (props: Props) => Record<string, unknown>;
};

const MAPPINGS: Record<string, Mapping> = {
  // Account created — the primary post-install conversion for every channel.
  sign_up: {
    eventName: 'af_complete_registration',
    values: (props) => ({ af_registration_method: props?.method ?? 'unknown' }),
  },

  // Finished onboarding: the "set up far enough to be worth something" signal.
  onboarding_completed: {
    eventName: 'af_tutorial_completion',
    values: (props) => ({ af_success: true, af_content_id: props?.primary_goal ?? null }),
  },

  // First real money action. This is Stash's activation event, and the one
  // worth optimising acquisition against rather than raw installs.
  activated: {
    eventName: 'af_achievement_unlocked',
    values: (props) => ({ af_description: props?.first_action ?? 'unknown' }),
  },

  // Paywall reach — the denominator for channel-level conversion rate.
  paywall_viewed: {
    eventName: 'af_content_view',
    values: (props) => ({ af_content_type: 'paywall', af_content_id: props?.trigger ?? null }),
  },

  // Trial start. Revenue lands later via af_subscribe.
  free_trial_started: {
    eventName: 'af_start_trial',
    values: (props) => ({ af_content_id: props?.trigger ?? null }),
  },
};

/**
 * Resolve a PostHog event to its AppsFlyer counterpart, or null when the event
 * isn't one of the channel events.
 */
export function appsFlyerEventFor(
  event: string,
  props?: Props
): { eventName: string; eventValues: Record<string, unknown> } | null {
  const mapping = MAPPINGS[event];
  if (!mapping) return null;
  return {
    eventName: mapping.eventName,
    eventValues: mapping.values ? mapping.values(props) : {},
  };
}

/** Event names mirrored to AppsFlyer — exported for tests and documentation. */
export const APPSFLYER_MIRRORED_EVENTS = Object.keys(MAPPINGS);
