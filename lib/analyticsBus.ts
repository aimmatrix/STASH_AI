/**
 * Analytics bus: small in-memory state that analytics and product code share
 * without importing each other (final_design.md §B.3, §D.1, §E).
 *
 * - Network cache: `NetworkProvider` notes every online/offline change, so an
 *   event's `net` prop is read synchronously (never a NetInfo call at capture).
 * - Ask and error registry: `track()` notes every event it sends; the feedback
 *   prompt reads when the app last showed an ask (`lastAskAt`) or hit an error
 *   (`lastErrorAt`) and stays quiet after either.
 * - Subscribers: in-process listeners for sent events (e.g. Undo cancels the
 *   feedback prompt). Each runs in its own try/catch.
 * - Busy surfaces: UI that must not be talked over (PromoBanner countdown).
 * - Before-reset hooks: run just before every `posthog.reset()` so open expense
 *   journeys end under the identity they started with.
 *
 * Pure and dependency-free: no React, no native module, no PostHog, no imports.
 * Nothing here ever throws into its caller.
 */

export type NetState = 'online' | 'offline' | 'unknown';

type Listener = (event: string, props: Readonly<Record<string, unknown>>) => void;

let netState: NetState = 'unknown';
let lastAsk: number | null = null;
let lastError: number | null = null;
const listeners = new Set<Listener>();
const busySurfaces = new Map<string, boolean>();
const beforeResetHooks = new Set<() => void>();

// ─── Network ─────────────────────────────────────────────────────────────────

/** true → online, false → offline, null/undefined (cold-start grace) → unknown. */
export function noteNetworkState(isOnline: boolean | null | undefined): void {
  netState = isOnline === true ? 'online' : isOnline === false ? 'offline' : 'unknown';
}

export function getNetworkState(): NetState {
  return netState;
}

// ─── Ask and error registry ──────────────────────────────────────────────────

/**
 * Events that put a prompt, sheet or offer in front of the user. Any of them in
 * the last 30 minutes keeps the feedback prompt away (one ask at a time).
 */
export const ASK_EXPOSURE_EVENTS: readonly string[] = [
  'review_prompt_requested',
  'pmf_survey_shown',
  'notif_preprompt_shown',
  'paywall_viewed',
  'pro_welcome_shown',
  'feature_tour_shown',
  'whats_new_shown',
  'weekly_sts_intro_shown',
  'retention_save_shown',
  'atlas_memory_prompt_shown',
  'coach_style_prompt_shown',
  'roast_prompt_shown',
  'promo_offer_shown',
  'scan_subscription_prompt_shown',
  'checkin_gate_shown',
  'signup_prompt_viewed',
  'scan_gift_shown',
  'onboarding_offer',
];

const ASK_SET = new Set(ASK_EXPOSURE_EVENTS);

function isErrorEvent(event: string, props: Readonly<Record<string, unknown>> | null | undefined): boolean {
  if (event.endsWith('_failed') || event.endsWith('_error')) return true;
  const code = props ? props.error_code : undefined;
  return code !== undefined && code !== null && code !== '';
}

/**
 * Called by `track()` with the final props of every event it sends. Updates the
 * ask/error registry, then notifies subscribers (each gets a frozen copy of the
 * props). Never throws.
 */
export function noteAnalyticsEvent(event: string, props: Readonly<Record<string, unknown>>): void {
  try {
    const now = Date.now();
    if (ASK_SET.has(event)) lastAsk = now;
    if (isErrorEvent(event, props)) lastError = now;
  } catch {
    // ignore
  }
  let current: Listener[] = [];
  try {
    current = [...listeners];
  } catch {
    return;
  }
  if (current.length === 0) return;
  // track() hands this same object to posthog.capture next, so subscribers get a
  // frozen shallow copy: none can add or change a prop after the policy ran.
  let snapshot: Readonly<Record<string, unknown>> = props;
  try {
    snapshot = Object.freeze({ ...props });
  } catch {
    // keep the original
  }
  for (const fn of current) {
    try {
      fn(event, snapshot);
    } catch {
      // One broken listener must not stop the others or reach track().
    }
  }
}

/** Listen to every event `track()` sends. Returns the unsubscribe function. */
export function subscribeAnalyticsEvents(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** ms epoch of the last ASK_EXPOSURE_EVENTS event in this process, or null. */
export function lastAskAt(): number | null {
  return lastAsk;
}

/** ms epoch of the last event with an `error_code` or a `_failed`/`_error` name, or null. */
export function lastErrorAt(): number | null {
  return lastError;
}

// ─── Busy surfaces ───────────────────────────────────────────────────────────

/**
 * A hidden surface is removed, not kept as `false`: ScreenOverlay names itself
 * per mount (`screen_overlay:<useId>`), so keeping hidden entries would grow the
 * map for the life of the process.
 */
export function noteBusySurface(name: string, visible: boolean): void {
  if (visible === true) busySurfaces.set(name, true);
  else busySurfaces.delete(name);
}

export function isAnyBusySurfaceVisible(): boolean {
  for (const visible of busySurfaces.values()) if (visible) return true;
  return false;
}

// ─── Before-reset hooks ──────────────────────────────────────────────────────

/** Run `fn` before every `posthog.reset()`. Returns the unregister function. */
export function registerBeforeResetHook(fn: () => void): () => void {
  beforeResetHooks.add(fn);
  return () => {
    beforeResetHooks.delete(fn);
  };
}

/** Each hook in registration order, each in its own try/catch. Never throws. */
export function runBeforeResetHooks(): void {
  let hooks: (() => void)[] = [];
  try {
    hooks = [...beforeResetHooks];
  } catch {
    return;
  }
  for (const hook of hooks) {
    try {
      hook();
    } catch {
      // A failing hook must not stop the next one or the reset itself.
    }
  }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

/** How many busy surfaces are registered (only visible ones are kept). Tests only. */
export function __busySurfaceCountForTests(): number {
  return busySurfaces.size;
}

/**
 * Back to the initial state: network 'unknown', no ask/error, no busy surface,
 * no subscribers. Before-reset hooks are KEPT: they are registered once at module
 * load (lib/expenseJourney.ts, §D.2), which a test cannot replay without
 * re-importing that module; tests that add their own hook unregister it with the
 * function `registerBeforeResetHook` returned.
 */
export function __resetAnalyticsBusForTests(): void {
  netState = 'unknown';
  lastAsk = null;
  lastError = null;
  listeners.clear();
  busySurfaces.clear();
}
