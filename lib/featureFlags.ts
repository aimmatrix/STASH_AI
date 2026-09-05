// Centralized feature-flag reader for app-level gates that can be flipped
// without an App Store resubmit. Values come from app.config.js → extra →
// featureFlags. Pushed to users via `eas update` (Expo's OTA channel) so the
// transition from "off" to "on" happens on the next app launch after the
// update lands — no native rebuild required.
//
// Each flag has a safe default. If the extra block is missing (e.g. running
// in a stripped-down test harness), the default keeps behavior conservative.

import Constants from 'expo-constants';

interface FeatureFlags {
    /** TrueLayer "Connect a bank" flow. Must stay false until TL has approved
     *  the AISP production application — otherwise users see TL's "Testing
     *  mode active" warning banner. Manual bank/card entry stays available
     *  regardless of this flag. */
    bankLinking: boolean;
    /** Enable Banking (PSD2 aggregator) "Connect a bank" flow — beta, trialled
     *  alongside TrueLayer. Stays false in production until the integration is
     *  deployed + commercial/production access is confirmed. `isEnableBankingEnabled()`
     *  additionally forces it ON in __DEV__ so it can be exercised in the
     *  simulator without flipping the OTA flag. */
    enableBanking: boolean;
    /** Salt Edge (FCA AISP #822499) "Connect a bank" flow — Test-access
     *  request submitted 2026-08-31, awaiting Salt Edge's manual review.
     *  Stays false until Test access is approved AND the connect-session
     *  issuer function exists (needs a Salt Edge API key, which the Test
     *  access dashboard won't generate until approval lands). The webhook
     *  receiver (supabase/functions/saltedge-callback) is already deployed
     *  and safe to leave on regardless of this flag — it no-ops on any
     *  callback with no matching bank_connections row. */
    saltEdge: boolean;
    /** Stripe Financial Connections "Connect a bank" flow. Unlike every other
     *  provider here, this has NO browser-redirect path — Stripe's native
     *  SDK (@stripe/stripe-react-native) renders the bank picker as a native
     *  sheet. That means flipping this flag alone does nothing until the app
     *  has been rebuilt with the SDK's native module linked in (an EAS/dev-
     *  client build, not an OTA update). Server side (stripe-bank-connect,
     *  stripe-sync-transactions) has existed since before this flag; the
     *  gap this closes is purely client-side wiring. */
    stripeFc: boolean;
    /** Plaid "Connect a bank" flow via Hosted Link — a plain https URL opened
     *  with expo-web-browser, NOT the native react-native-plaid-link-sdk.
     *  Same pure-JS shape as TrueLayer/Enable Banking, so `isPlaidEnabled()`
     *  force-enables it in __DEV__ like those two (see that getter's comment
     *  for why that's safe here but not for isStripeFcEnabled()). Stays false
     *  in production until the plaid-link-token/plaid-exchange edge functions
     *  are deployed and Plaid production access is confirmed. */
    plaid: boolean;
    /** Defer the end-of-onboarding Pro paywall (PMF activation fix 2026-06-29).
     *  When true (default), a brand-new user hands straight off from onboarding
     *  into the seeded affordability AHA instead of hitting a paywall first —
     *  the premature paywall was shown to 64% and converted ~0% because it
     *  gated value the user hadn't felt yet. The existing value-moment +
     *  Atlas-limit paywalls still capture the upsell AFTER first value. Flip to
     *  false via OTA (app.json extra.featureFlags) to instantly restore the old
     *  end-of-onboarding paywall if conversion regresses. */
    deferOnboardingPaywall: boolean;
    /** Summer Challenge (docs/SUMMER_CHALLENGE_SPEC.md). Ships false and stays
     *  false until the season launches — the server has its own independent
     *  kill switch (summer_config.active), so turning the season ON takes both
     *  this flag (OTA) and the config row (SQL). `isSummerChallengeEnabled()`
     *  forces it on in __DEV__ so the flow is buildable in the simulator. */
    summerChallenge: boolean;
    /** Back-to-school MacBook Neo giveaway (docs/GIVEAWAY_BTS_2026.md). Ships
     *  false until greenlit — the server has its own kill switch
     *  (giveaway_config.active), so launch takes this flag AND the config row.
     *  `isGiveawayEnabled()` forces it on in __DEV__ for the simulator. */
    giveaway: boolean;
    /** "Cut to the spine" (2026-09-05, memory project_focus_cut_to_spine).
     *  Off-thesis surfaces — tax, complaints, credit health, family,
     *  summer challenge, debt help — are HIDDEN everywhere (nav, dashboard,
     *  profile, and their own routes render FeatureUnavailable) while this is
     *  false. Deliberately NOT forced on in __DEV__: the simulator must show
     *  what users see. Flip here to bring the set back. See lib/featureGates.ts. */
    offThesisFeatures: boolean;
    /** Same pass, second tier: on-thesis but unproven at current volume —
     *  split bill, pots, money personality, auto-save, get money. Hidden from
     *  navigation only; routes stay reachable by deep link so existing users
     *  keep what they set up. Deletion waits for ≥300 MAU / 8 weeks of
     *  feature-stamped events. */
    unprovenNav: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
    bankLinking: false,
    enableBanking: false,
    saltEdge: false,
    stripeFc: false,
    plaid: false,
    deferOnboardingPaywall: true,
    summerChallenge: false,
    giveaway: false,
    offThesisFeatures: false,
    unprovenNav: false,
};

function readRaw(): Partial<FeatureFlags> {
    const fromExtra = (Constants.expoConfig?.extra as { featureFlags?: Partial<FeatureFlags> } | undefined)?.featureFlags;
    return fromExtra ?? {};
}

function resolve(): FeatureFlags {
    const raw = readRaw();
    return {
        bankLinking: typeof raw.bankLinking === 'boolean' ? raw.bankLinking : DEFAULT_FLAGS.bankLinking,
        enableBanking: typeof raw.enableBanking === 'boolean' ? raw.enableBanking : DEFAULT_FLAGS.enableBanking,
        saltEdge: typeof raw.saltEdge === 'boolean' ? raw.saltEdge : DEFAULT_FLAGS.saltEdge,
        stripeFc: typeof raw.stripeFc === 'boolean' ? raw.stripeFc : DEFAULT_FLAGS.stripeFc,
        plaid: typeof raw.plaid === 'boolean' ? raw.plaid : DEFAULT_FLAGS.plaid,
        deferOnboardingPaywall:
            typeof raw.deferOnboardingPaywall === 'boolean'
                ? raw.deferOnboardingPaywall
                : DEFAULT_FLAGS.deferOnboardingPaywall,
        summerChallenge:
            typeof raw.summerChallenge === 'boolean' ? raw.summerChallenge : DEFAULT_FLAGS.summerChallenge,
        giveaway: typeof raw.giveaway === 'boolean' ? raw.giveaway : DEFAULT_FLAGS.giveaway,
        offThesisFeatures:
            typeof raw.offThesisFeatures === 'boolean' ? raw.offThesisFeatures : DEFAULT_FLAGS.offThesisFeatures,
        unprovenNav: typeof raw.unprovenNav === 'boolean' ? raw.unprovenNav : DEFAULT_FLAGS.unprovenNav,
    };
}

// Cached at module init. App.config.js values are baked in at bundle time, so
// re-reading on every call is wasted work. Hot-reloading the bundle (during
// dev) reloads this module too, picking up any local edits.
const FLAGS: FeatureFlags = resolve();

export function isBankLinkingEnabled(): boolean {
    return FLAGS.bankLinking;
}

// Forced on in dev so the Enable Banking beta flow is reachable in the
// simulator without an OTA flag flip; honours the OTA flag in production.
export function isEnableBankingEnabled(): boolean {
    return FLAGS.enableBanking || __DEV__;
}

export function isOnboardingPaywallDeferred(): boolean {
    return FLAGS.deferOnboardingPaywall;
}

export function isSaltEdgeEnabled(): boolean {
    return FLAGS.saltEdge || __DEV__;
}

// Deliberately NOT `|| __DEV__` like the other bank providers above. Those
// are pure JS (expo-web-browser) and work in any dev client immediately.
// Stripe Financial Connections needs @stripe/stripe-react-native's native
// module linked in — force-true-in-dev would crash on any existing dev
// client/simulator build made before that native rebuild happens. Flip this
// on deliberately (app.config.js extra.featureFlags.stripeFc) only after a
// fresh EAS/dev-client build that includes the plugin.
export function isStripeFcEnabled(): boolean {
    return FLAGS.stripeFc;
}

// Forced on in dev, same as isEnableBankingEnabled()/isSaltEdgeEnabled() —
// Plaid Hosted Link is pure JS (expo-web-browser opening a plain https URL),
// so there's no native-module rebuild gap to worry about. Safe to exercise in
// any existing dev client/simulator build the moment the edge functions exist,
// unlike isStripeFcEnabled() above which must NOT force-on because that
// provider needs a native SDK linked in via a real rebuild first.
export function isPlaidEnabled(): boolean {
    return FLAGS.plaid || __DEV__;
}

// Forced on in dev so the challenge flow is reachable in the simulator without
// an OTA flag flip; honours the OTA flag in production.
export function isSummerChallengeEnabled(): boolean {
    // Off-thesis gate wins even in dev (cut-to-the-spine pass, 2026-09-05).
    if (!FLAGS.offThesisFeatures) return false;
    return FLAGS.summerChallenge || __DEV__;
}

// Back-to-school giveaway — same shape: dev builds always see it, production
// honours the baked flag. The server's giveaway_config.active is the real gate.
export function isGiveawayEnabled(): boolean {
    return FLAGS.giveaway || __DEV__;
}

export function getAllFlags(): Readonly<FeatureFlags> {
    return FLAGS;
}

// ── Cut to the spine (2026-09-05) ─────────────────────────────────────────────
// Raw readers for lib/featureGates.ts. Prefer isFeatureAvailable()/isFeatureInNav()
// there over calling these directly.
export function areOffThesisFeaturesEnabled(): boolean {
    return FLAGS.offThesisFeatures;
}
export function isUnprovenNavEnabled(): boolean {
    return FLAGS.unprovenNav;
}
