// lib/proFeatures.ts
//
// Single source of truth for the v2 Stash Pro tier. Everything that advertises
// or gates Pro should read from here so the paywall, the profile upsell card,
// and the per-feature lock screens never drift apart again (they used to: the
// paywall listed 6 features, the profile card listed 4 different unreleased
// ones, and neither matched what's actually gated).
//
// - PRO_FEATURES        → the headline list shown on the paywall + profile card
// - FREE_VS_PRO         → the side-by-side comparison rows
// - GATE_COPY / getGateCopy → per-feature copy for ProGate lock screens

/**
 * Merchant/name written to the `subscriptions` table for the user's own Stash
 * Pro plan (see ensureStashProSync in lib/subscription.ts).
 *
 * Lives here rather than in lib/subscription.ts so surfaces that merely *list*
 * subscriptions can tell the app's own store-billed row apart from ones the
 * user tracks themselves, without importing RevenueCat and AsyncStorage.
 */
export const STASH_PRO_NAME = 'Stash AI Pro';


export type ProCategory = 'ai' | 'banking' | 'planning' | 'social' | 'core';

/**
 * Why a catalog entry can be hidden from the paywall. The paywall must never
 * advertise something the user cannot reach after tapping Subscribe:
 * - 'bankLinking'  — no UK bank provider is live in production; shown only
 *                    once the bankLinking flag is on.
 * - 'offThesis'    — hidden by the cut-to-the-spine pass (tax, debt planner)
 *                    while offThesisFeatures is false.
 * - 'unprovenNav'  — nav-hidden second tier (family, money profile) while
 *                    unprovenNav is false. Split bills are force-live in
 *                    lib/featureGates.ts, so receipt splits stay listed.
 */
export type ProVisibility = 'bankLinking' | 'offThesis' | 'unprovenNav';

export function isProVisibilitySatisfied(v: ProVisibility | undefined, flags: ProVisibilityFlags = readVisibilityFlags()): boolean {
  if (!v) return true;
  if (v === 'bankLinking') return flags.bankLinking;
  if (v === 'offThesis') return flags.offThesis;
  return flags.unprovenNav;
}

export interface ProVisibilityFlags {
  bankLinking: boolean;
  offThesis: boolean;
  unprovenNav: boolean;
}

/**
 * Reads the live flags. Required lazily so this module stays importable in
 * plain unit tests: lib/featureFlags pulls expo-constants → expo-modules-core,
 * which crashes at load in suites that don't mock it (a known jest gotcha).
 * A resolution failure counts as "everything hidden" — the safe direction for
 * a paywall.
 */
export function readVisibilityFlags(): ProVisibilityFlags {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const flags = require('./featureFlags') as {
      isBankLinkingEnabled: () => boolean;
      isStripeFcEnabled: () => boolean;
      areOffThesisFeaturesEnabled: () => boolean;
      isUnprovenNavEnabled: () => boolean;
    };
    return {
      // Any production bank provider (TrueLayer or Stripe FC). Salt Edge /
      // Plaid helpers are dev-forced, so they are deliberately not consulted.
      bankLinking: flags.isBankLinkingEnabled() || flags.isStripeFcEnabled(),
      offThesis: flags.areOffThesisFeaturesEnabled(),
      unprovenNav: flags.isUnprovenNavEnabled(),
    };
  } catch {
    return { bankLinking: false, offThesis: false, unprovenNav: false };
  }
}

export interface ProFeature {
  /** Stable key, also used as a ProGate featureKey. */
  key: string;
  /** Short label for the paywall / card list. */
  title: string;
  /** One-line benefit. */
  blurb: string;
  /** lucide-react-native icon name. */
  icon: string;
  category: ProCategory;
  /** When set, the entry is listed only while the matching flag is on. */
  visibleWhen?: ProVisibility;
}

/**
 * The curated headline list of what Stash Pro unlocks in v2. Ordered by
 * perceived value. Consumed by ProPaywallModal + the profile upsell card.
 */
export const PRO_FEATURES: ProFeature[] = [
  // Student thesis first: the things a free user actually hits in week one.
  { key: 'runwayHistory', title: 'Runway history & leak analysis', blurb: 'Every stretch you have made it through, and what kept eating the money. Starting a runway stays free.', icon: 'Timer', category: 'planning' },
  { key: 'scoreBreakdown', title: 'Statement score breakdown', blurb: 'The full pillar-by-pillar read on your bank statement — what is dragging the score and the fix for each.', icon: 'ClipboardList', category: 'planning' },
  { key: 'atlasUnlimited', title: 'Unlimited Atlas AI', blurb: 'Unlimited AI money chat — no daily cap (free: 5/day).', icon: 'Sparkles', category: 'ai' },
  { key: 'scanReceipts', title: 'Screenshot scan', blurb: 'Snap your bank app — AI logs every transaction for you.', icon: 'Camera', category: 'ai' },
  { key: 'cashflow', title: 'Cashflow forecast', blurb: 'See your pay-cycle future before it happens.', icon: 'Activity', category: 'planning' },
  { key: 'voice', title: 'Voice mode', blurb: 'Talk to your AI — voice in and voice out (speech-to-text + text-to-speech).', icon: 'Mic', category: 'ai' },
  { key: 'solonCall', title: 'Solon voice calls', blurb: 'Call Solon, your proactive AI money advisor.', icon: 'PhoneCall', category: 'ai' },
  { key: 'simulator', title: 'Time-travel simulator', blurb: 'Model any "what if?" on your money.', icon: 'Wand2', category: 'planning' },
  { key: 'netWorth', title: 'Net worth dashboard', blurb: 'Track your total wealth across every account.', icon: 'TrendingUp', category: 'planning' },
  { key: 'insights', title: 'Live AI insights & audits', blurb: 'Monthly audits, reports and subscription audits, on demand.', icon: 'ScanLine', category: 'ai' },
  { key: 'nearbyRecommendations', title: 'Nearby spots in your budget', blurb: 'Ask Atlas for real places to eat near you, with accurate prices matched to your budget.', icon: 'MapPin', category: 'ai' },
  { key: 'atlas_checkin', title: 'Atlas check-ins', blurb: 'Atlas spots the shop you keep going back to, asks what you buy, and finds cheaper swaps for it.', icon: 'ShoppingBasket', category: 'ai' },
  { key: 'sharedGoals', title: 'Shared goals + sub-goals', blurb: 'Save together, with group chat and milestone sub-goals.', icon: 'Target', category: 'social' },
  { key: 'unlimited', title: 'Unlimited pots & goals', blurb: 'No 3-pot / 3-goal limit, plus CSV/PDF export.', icon: 'Infinity', category: 'core' },
  // Not reachable today — listed only when their flag is on (see ProVisibility).
  { key: 'banking', title: 'Bank sync & multiple accounts', blurb: 'Auto-import transactions and link multiple bank accounts.', icon: 'Landmark', category: 'banking', visibleWhen: 'bankLinking' },
  { key: 'tax', title: 'AI tax assistant', blurb: 'Multi-region + UK tax chat, follow-ups and scenarios (the calculator stays free).', icon: 'Receipt', category: 'planning', visibleWhen: 'offThesis' },
  { key: 'debtPlanner', title: 'AI debt planner', blurb: 'Snowball / avalanche payoff strategy and projected debt-free date.', icon: 'TrendingDown', category: 'planning', visibleWhen: 'offThesis' },
  // 'obligations' intentionally removed — adding bills is now FREE (Feature I).
  // The AI subscription audit (audit tab) stays Pro.
  { key: 'scanReceipt', title: 'Receipt scan for splits', blurb: 'Snap the receipt — AI itemises it and splits who-had-what for you.', icon: 'ReceiptText', category: 'ai' },
  { key: 'familyChores', title: 'Family chores', blurb: 'Set paid chores for the family, approve them when done, and send the reward straight away.', icon: 'HandCoins', category: 'social', visibleWhen: 'unprovenNav' },
  { key: 'familyMonitoring', title: 'Family monitoring', blurb: 'With their consent, see a linked family member’s spending totals and categories, and set spending limits.', icon: 'ShieldCheck', category: 'social', visibleWhen: 'unprovenNav' },
  { key: 'moneyPersonality', title: 'Money Profile', blurb: 'Stash learns how you really spend, notices when your habits shift, and coaches you on it.', icon: 'Brain', category: 'ai', visibleWhen: 'unprovenNav' },
];

/**
 * The catalog the paywall, the profile upsell card and the welcome sheet
 * should render: PRO_FEATURES minus anything the current flags make
 * unreachable. Pass explicit flags in tests.
 */
export function getProFeatures(flags: ProVisibilityFlags = readVisibilityFlags()): ProFeature[] {
  return PRO_FEATURES.filter(f => isProVisibilitySatisfied(f.visibleWhen, flags));
}

/** Side-by-side comparison rows (free vs pro) for a comparison surface. */
export const FREE_VS_PRO: { label: string; free: string; pro: string; visibleWhen?: ProVisibility }[] = [
  { label: 'Start a runway', free: '✓', pro: '✓' },
  { label: 'Runway history & leak analysis', free: '—', pro: '✓' },
  { label: 'Statement score', free: 'Headline score', pro: 'Full breakdown' },
  { label: 'Atlas AI chat', free: '5 / day', pro: 'Unlimited' },
  { label: 'Pots & goals', free: '3 each', pro: 'Unlimited' },
  { label: 'Voice (speech ↔ text)', free: '—', pro: '✓' },
  { label: 'Solon voice calls', free: '1 free call', pro: 'Unlimited' },
  { label: 'Bank sync & multiple accounts', free: '—', pro: '✓', visibleWhen: 'bankLinking' },
  { label: 'Tax calculator', free: '✓', pro: '✓', visibleWhen: 'offThesis' },
  { label: 'AI tax assistant + scenarios', free: '—', pro: '✓', visibleWhen: 'offThesis' },
  { label: 'Net worth & cashflow', free: '—', pro: '✓' },
  { label: 'Money Profile engine', free: '—', pro: '✓', visibleWhen: 'unprovenNav' },
  { label: 'Time-travel simulator', free: '—', pro: '✓' },
  { label: 'AI debt planner', free: 'Basic tracking', pro: 'AI strategy', visibleWhen: 'offThesis' },
  { label: 'Bills & obligations', free: '✓', pro: '✓' },
  { label: 'Split bills (create + settle)', free: '✓', pro: '✓' },
  { label: 'Scan receipt → AI splits it', free: '—', pro: '✓' },
  { label: 'Shared goals + sub-goals', free: '—', pro: '✓' },
  { label: 'Group chat history', free: 'Last 50', pro: 'Unlimited' },
  { label: 'CSV / PDF export', free: '—', pro: '✓' },
  { label: 'Screenshot transaction scan', free: '—', pro: '✓' },
  { label: 'Nearby food finder (real prices)', free: '—', pro: '✓' },
  { label: 'Group challenges', free: 'Join any · run 1', pro: 'Run unlimited' },
  { label: 'Family chores & rewards', free: 'Join a family', pro: 'Create chores, approve & send money', visibleWhen: 'unprovenNav' },
];

export function getFreeVsPro(flags: ProVisibilityFlags = readVisibilityFlags()): typeof FREE_VS_PRO {
  return FREE_VS_PRO.filter(r => isProVisibilitySatisfied(r.visibleWhen, flags));
}

/** Per-feature copy for ProGate lock screens. */
export const GATE_COPY: Record<string, { title: string; description: string }> = {
  netWorth: { title: 'Net Worth', description: 'Track your total wealth across every account and watch it grow — with Stash Pro.' },
  cashflow: { title: 'Cashflow Forecast', description: 'See your pay-cycle future before it happens — with Stash Pro.' },
  simulator: { title: 'Time-Travel Simulator', description: 'Model any "what if?" on your money — with Stash Pro.' },
  splitBills: { title: 'Pro splits the receipt for you', description: 'Splitting and settling bills is free. Go Pro to snap a receipt and let the AI itemise it — who had what, with tax and service shared fairly.' },
  scanReceipt: { title: 'Scan the receipt', description: 'Snap a receipt and let the AI split it line-by-line — who had what, tax and service shared fairly — with Stash Pro. Creating and settling a split bill is free.' },
  tax: { title: 'AI Tax Assistant', description: 'Ask follow-up tax questions and run scenarios — with Stash Pro. The tax calculator stays free.' },
  // 'obligations' gate removed — bills & subscriptions are now free (Feature I).
  debtPlanner: { title: 'AI Debt Planner', description: 'Optimize payoff with snowball / avalanche strategy and a projected debt-free date — with Stash Pro.' },
  subGoals: { title: 'Sub-goals', description: 'Break a goal into milestones — with Stash Pro.' },
  chatHistory: { title: 'Full chat history', description: 'Read your group goal chat beyond the last 50 messages — with Stash Pro.' },
  banking: { title: 'Bank Sync', description: 'Auto-import transactions and link multiple accounts — with Stash Pro.' },
  scanReceipts: { title: 'Screenshot Scan', description: 'Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.' },
  moneyPersonality: { title: 'Your Money Profile', description: 'Stash learns how you really spend, what trips up your budget, and how your habits change over time — and Atlas coaches you on it. With Stash Pro.' },
  // CREATING runways is free forever — it is the acquisition hook for users
  // with no income, and gating it would lock out exactly the cohort the feature
  // exists for. Only the history + leak analysis is Pro.
  // The weekly-plan student's Home ask (components/plan/PlanProCard). Copy
  // only — deliberately NOT in PRO_FEATURES: making the weekly plan is free,
  // and a headline tile would read as if the plan itself were gated.
  weeklyPlan: { title: 'Keep your week on autopilot', description: 'A fresh statement scan each month keeps your rent and bills current, Solon coaches you through the week, and you hear before rent lands — with Stash Pro. Making the plan stays free.' },
  scoreBreakdown: { title: 'Your full score breakdown', description: 'See every pillar behind your statement score — what is dragging it down and the fix for each — with Stash Pro. The headline score stays free.' },
  runwayHistory: { title: 'Your runway history', description: 'Every stretch you have made it through, plus leak analysis — what keeps eating the money, and by how much. With Stash Pro. Creating runways stays free.' },
  nearbyRecommendations: { title: 'Nearby spots in your budget', description: 'Share your location and Atlas finds real places to eat near you — with accurate prices from Google, matched to what you want to spend. With Stash Pro.' },
  // Atlas check-ins. Noticing the repeat shop and ASKING about it is free —
  // the nudge is what makes the habit visible, and gating it would gate the
  // insight. Only the cheaper-swap research (a live product lookup per item)
  // is Pro, which is also where the cost sits.
  atlas_checkin: { title: 'Cheaper swaps for your regular shop', description: 'Tell Atlas what you pick up at the shop you keep going back to, and it finds cheaper alternatives for each item — with what you would save every month. With Stash Pro.' },
  // Challenges are a GROWTH feature and stay free: joining is unlimited for
  // everyone forever, because the invited-friend → signup loop is the point.
  // Only RUNNING several of your own at once is Pro. Deliberately absent from
  // PRO_FEATURES — putting it on the paywall's headline list would imply the
  // feature itself is gated, which it is not.
  challengeSlots: { title: 'Run more than one challenge', description: 'Keep several group challenges going at once — with Stash Pro. Joining your friends’ challenges is free and always unlimited.' },
  // Being IN a family and doing chores is free — only running one (creating
  // chores, approving them, sending the reward) is Pro, mirroring challenges.
  familyChores: { title: 'Family chores is a Pro feature', description: 'Set paid chores for your family, approve them when they are done, and send the reward straight from your balance — with Stash Pro. Joining a family and doing chores stays free.' },
  // Same shape as familyChores: the MEMBER side (agreeing, seeing the limits
  // set on them) is free forever — only the parent's summary + limit tools are
  // Pro. Consent is required either way; Pro never buys a look at someone's
  // individual transactions, which the server does not return at all.
  familyMonitoring: { title: 'Family monitoring is a Pro feature', description: 'With their agreement, see a linked family member’s weekly and monthly spending summary — totals and categories only, never individual transactions — and set spending limits with alerts. With Stash Pro.' },
};

export function getGateCopy(key?: string): { title: string; description: string } | null {
  if (!key) return null;
  return GATE_COPY[key] ?? null;
}
