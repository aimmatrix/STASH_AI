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
    /** Master switch for every Open Banking provider (TrueLayer, Enable Banking,
     *  Salt Edge, Plaid). Hidden per PLAN Decision 3 (22 Sep 2026): no UK bank
     *  works in production, so the connect buttons and the provider routes go
     *  away while this is false, and a grandfathered connection's notes stop
     *  asking for a reconnect. The static copy that offered bank linking (FAQ,
     *  the empty Cards tile) was reworded for good, not per flag. Each provider
     *  getter ANDs this in, so the __DEV__ force-on no longer reaches the
     *  simulator either: the sim shows what users see. Existing connections keep
     *  their list, sync (until the consent lapses) and disconnect (D10).
     *  Restore = this true AND the provider flag. */
    openBanking: boolean;
    /** TrueLayer "Connect a bank" flow. Must stay false until TL has approved
     *  the AISP production application — otherwise users see TL's "Testing
     *  mode active" warning banner. Manual bank/card entry stays available
     *  regardless of this flag. */
    bankLinking: boolean;
    /** Enable Banking (PSD2 aggregator) "Connect a bank" flow — beta, trialled
     *  alongside TrueLayer. Stays false in production until the integration is
     *  deployed + commercial/production access is confirmed. `isEnableBankingEnabled()`
     *  additionally forces it ON in __DEV__ so it can be exercised in the
     *  simulator without flipping the OTA flag.
     *  Before turning it on for users: its "Disconnect" (app/connected-accounts.tsx)
     *  deletes bank_connections client-side, which is SELECT-only, so it always
     *  fails. It needs a server route first (__tests__/bankAccountClientWritesGuard.test.ts). */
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
    /** Plaid "Connect a bank" flow via Hosted Link — a plain https URL opened
     *  with expo-web-browser, NOT the native react-native-plaid-link-sdk.
     *  Same pure-JS shape as TrueLayer/Enable Banking, so `isPlaidEnabled()`
     *  force-enables it in __DEV__ like those two (see that getter's comment
     *  for why that is safe for a pure-JS provider). Stays false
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
    /** "Cut to the spine" (2026-09-05, memory project_focus_cut_to_spine).
     *  Off-thesis surfaces (only Open Banking's provider routes remain; tax,
     *  complaints, credit health, summer challenge and debt help were deleted
     *  on 26 Oct 2026) are HIDDEN everywhere (nav, dashboard,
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
    /** Six-habit swipe onboarding for fresh drafts. Default on; bake
     * STASH_SWIPE_ONBOARDING=0 for a Questions rollback. Existing drafts
     * always resume their recorded variant. */
    swipeOnboarding: boolean;
    /** The vNext onboarding (docs/verification/onboarding-vnext) for fresh
     * drafts. Default on (decision D18, 25 Oct 2026); bake
     * STASH_ONBOARDING_VNEXT=0 to fall back to swipe at build time. Swipe and
     * Questions stay in the code for one release, and existing drafts always
     * resume their recorded variant. */
    onboardingVNext: boolean;
    /** Seven-day access pilot surfaces (offer, banner, recap, expiry). Default
     *  off; a bundle built with STASH_ACCESS_PILOT=1 shows them to accounts the
     *  server has made pilot members. Not forced on in __DEV__: the simulator
     *  shows what the bundle's users would see. Server switches are separate
     *  (access_pilot_config) and are the authority. */
    accessPilot: boolean;
    /** "£700 for bills ›" under the daily safe-to-spend ring. Off by default and
     *  not forced on in __DEV__: the simulator shows what users see. Accounts
     *  created before `billsLineFrom` keep the layout they know. */
    billsLine: boolean;
    /** First day ('YYYY-MM-DD', from midnight UTC) whose new accounts see the bills
     *  line. null or malformed = nobody sees it, even with `billsLine` on, so a
     *  missing date can never put it in front of every existing user. */
    billsLineFrom: string | null;
    /** Stash Bot leads sign-up: you choose its colour and name on the first
     *  screen, then it reacts on every step; the statement upload moves into
     *  Bills; a lapsed account's named bot sleeps on Today. Off by default and
     *  not forced on in __DEV__. A bundle built with STASH_BOT_ONBOARDING=1
     *  turns it on; ship it only with the free-Pro pilot on, or a new account
     *  meets a bot it can't open. */
    botOnboarding: boolean;
    /** Catch-up check-ins (docs/implementation/catch-up/CONTRACT.md): the durable
     *  check-in facts, no-spend and weekly progress behind lib/catchUp. Off by
     *  default and not forced on in __DEV__: the simulator shows what users see.
     *  Off = lib/catchUp's hook is inert (no reads, writes or listeners) and no
     *  surface that depends on it appears; existing logging is untouched. */
    catchUpPilot: boolean;
    /** Money Stretch "Make it last" offer (docs/plans/money-stretch-plan-2026-11-05.md,
     *  section 6): the automatic bottom sheet, the quiet Home row, and the budget
     *  push that only fires for a category running ahead of pace. Off by default
     *  (a bundle built with STASH_MONEY_STRETCH_OFFER=1 turns it on) and forced on
     *  in __DEV__ by `isMoneyStretchOfferEnabled()` like the other beta flags. The
     *  "When does your next money come in?" date chooser is NOT behind it: that is
     *  a correctness fix for the fixed-date stretch figure. */
    moneyStretchOffer: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
    openBanking: false,
    bankLinking: false,
    enableBanking: false,
    saltEdge: false,
    plaid: false,
    deferOnboardingPaywall: true,
    offThesisFeatures: false,
    unprovenNav: false,
    swipeOnboarding: true,
    onboardingVNext: true,
    accessPilot: false,
    billsLine: false,
    billsLineFrom: null,
    botOnboarding: false,
    catchUpPilot: false,
    moneyStretchOffer: false,
};

function readRaw(): Partial<FeatureFlags> {
    const fromExtra = (Constants.expoConfig?.extra as { featureFlags?: Partial<FeatureFlags> } | undefined)?.featureFlags;
    return fromExtra ?? {};
}

function resolve(): FeatureFlags {
    const raw = readRaw();
    return {
        openBanking: typeof raw.openBanking === 'boolean' ? raw.openBanking : DEFAULT_FLAGS.openBanking,
        bankLinking: typeof raw.bankLinking === 'boolean' ? raw.bankLinking : DEFAULT_FLAGS.bankLinking,
        enableBanking: typeof raw.enableBanking === 'boolean' ? raw.enableBanking : DEFAULT_FLAGS.enableBanking,
        saltEdge: typeof raw.saltEdge === 'boolean' ? raw.saltEdge : DEFAULT_FLAGS.saltEdge,
        plaid: typeof raw.plaid === 'boolean' ? raw.plaid : DEFAULT_FLAGS.plaid,
        deferOnboardingPaywall:
            typeof raw.deferOnboardingPaywall === 'boolean'
                ? raw.deferOnboardingPaywall
                : DEFAULT_FLAGS.deferOnboardingPaywall,
        offThesisFeatures:
            typeof raw.offThesisFeatures === 'boolean' ? raw.offThesisFeatures : DEFAULT_FLAGS.offThesisFeatures,
        unprovenNav: typeof raw.unprovenNav === 'boolean' ? raw.unprovenNav : DEFAULT_FLAGS.unprovenNav,
        swipeOnboarding:
            typeof raw.swipeOnboarding === 'boolean' ? raw.swipeOnboarding : DEFAULT_FLAGS.swipeOnboarding,
        onboardingVNext:
            typeof raw.onboardingVNext === 'boolean' ? raw.onboardingVNext : DEFAULT_FLAGS.onboardingVNext,
        accessPilot: typeof raw.accessPilot === 'boolean' ? raw.accessPilot : DEFAULT_FLAGS.accessPilot,
        billsLine: typeof raw.billsLine === 'boolean' ? raw.billsLine : DEFAULT_FLAGS.billsLine,
        billsLineFrom: typeof raw.billsLineFrom === 'string' ? raw.billsLineFrom : DEFAULT_FLAGS.billsLineFrom,
        botOnboarding: typeof raw.botOnboarding === 'boolean' ? raw.botOnboarding : DEFAULT_FLAGS.botOnboarding,
        catchUpPilot: typeof raw.catchUpPilot === 'boolean' ? raw.catchUpPilot : DEFAULT_FLAGS.catchUpPilot,
        moneyStretchOffer:
            typeof raw.moneyStretchOffer === 'boolean' ? raw.moneyStretchOffer : DEFAULT_FLAGS.moneyStretchOffer,
    };
}

// Cached at module init. App.config.js values are baked in at bundle time, so
// re-reading on every call is wasted work. Hot-reloading the bundle (during
// dev) reloads this module too, picking up any local edits.
const FLAGS: FeatureFlags = resolve();

// Open Banking master switch (PLAN Decision 3, 22 Sep 2026). Deliberately NOT
// forced on in __DEV__: the simulator must show what users see. Every provider getter below ANDs it in.
export function isOpenBankingEnabled(): boolean {
    return FLAGS.openBanking;
}

export function isBankLinkingEnabled(): boolean {
    return FLAGS.openBanking && FLAGS.bankLinking;
}

// Forced on in dev so the Enable Banking beta flow is reachable in the
// simulator without an OTA flag flip; honours the OTA flag in production.
// The Open Banking master switch wins over the dev force-on.
export function isEnableBankingEnabled(): boolean {
    return FLAGS.openBanking && (FLAGS.enableBanking || __DEV__);
}

export function isOnboardingPaywallDeferred(): boolean {
    return FLAGS.deferOnboardingPaywall;
}

export function isSaltEdgeEnabled(): boolean {
    return FLAGS.openBanking && (FLAGS.saltEdge || __DEV__);
}

// Forced on in dev, same as isEnableBankingEnabled()/isSaltEdgeEnabled() —
// Plaid Hosted Link is pure JS (expo-web-browser opening a plain https URL),
// so there's no native-module rebuild gap to worry about. Safe to exercise in
// any existing dev client/simulator build the moment the edge functions exist.
// A provider that needed a native SDK could not be force-enabled this way.
// The Open Banking master switch wins over the dev force-on.
export function isPlaidEnabled(): boolean {
    return FLAGS.openBanking && (FLAGS.plaid || __DEV__);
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

// Swipe is the default. STASH_SWIPE_ONBOARDING=0 restores Questions for fresh drafts.
// Compatible with bundles configured with
// STASH_SWIPE_ONBOARDING=1; no __DEV__ force-on (see the flag's comment).
export function isSwipeOnboardingEnabled(): boolean {
    return FLAGS.swipeOnboarding;
}

// The vNext onboarding, on by default. No __DEV__ force-on here: development
// builds can still switch flows through the explicit flow picker
// (lib/plan/onboardingFlow.ts), so the simulator's default flow matches what
// users get. STASH_ONBOARDING_VNEXT=0 (app.config.js) restores swipe.
export function isOnboardingVNextEnabled(): boolean {
    return FLAGS.onboardingVNext;
}

// Seven-day access pilot surfaces. Off by default; see the flag's comment.
export function isAccessPilotEnabled(): boolean {
    return FLAGS.accessPilot;
}

/**
 * Whether an account created at `createdAt` (auth user.created_at) is in the
 * bills-line cohort. Pure, so the rule is tested without the bundle's flags:
 * off, no valid start day or no creation time all mean "not shown".
 */
export function inBillsLineCohort(
    createdAt: string | null | undefined,
    enabled: boolean,
    from: string | null,
): boolean {
    if (!enabled || !from || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !createdAt) return false;
    // Midnight UTC of the start day: no Intl time-zone data needed, and in
    // British Summer Time the cutoff is 1am UK time rather than midnight.
    const start = Date.parse(`${from}T00:00:00Z`);
    const created = Date.parse(createdAt);
    if (Number.isNaN(start) || Number.isNaN(created)) return false;
    return created >= start;
}

// The bills line for this account, from this bundle's flags.
export function isBillsLineShownFor(createdAt: string | null | undefined): boolean {
    return inBillsLineCohort(createdAt, FLAGS.billsLine, FLAGS.billsLineFrom);
}

// Stash Bot leads sign-up and sleeps on Today after Pro ends. Off by default; see the flag's comment.
export function isBotOnboardingEnabled(): boolean {
    return FLAGS.botOnboarding;
}

// Catch-up check-ins (lib/catchUp). Off by default; see the flag's comment.
export function isCatchUpPilotEnabled(): boolean {
    return FLAGS.catchUpPilot;
}

// Money Stretch "Make it last" offer. Off in production config; on in __DEV__ so
// the simulator exercises it (the flag is pure JS: no native rebuild gap). The
// date chooser for stretch users is not gated by this.
export function isMoneyStretchOfferEnabled(): boolean {
    return FLAGS.moneyStretchOffer || __DEV__;
}
