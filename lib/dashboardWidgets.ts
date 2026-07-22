// lib/dashboardWidgets.ts
// Registry of all dashboard widgets — types, metadata, and helpers.
// This is the single source of truth for widget ids, titles, and default order.

import type { LucideIcon } from 'lucide-react-native';
import {
  Activity,
  CalendarDays,
  CreditCard,
  Gem,
  Inbox,
  Landmark,
  ListChecks,
  Phone,
  PieChart,
  Scale,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react-native';

export type DashboardWidgetId =
  | 'aiWhisper'
  | 'solonCall'
  | 'habitChange'
  | 'budgetRebalance'
  | 'firstWins'
  | 'creditCard'
  | 'reviewTransactions'
  | 'topGoal'
  | 'solonFlags'
  | 'taxCard'
  | 'categoryBudgets'
  | 'monthlyReview'
  | 'cashflow'
  | 'netWorth';

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  /** English source string (localized at render via translateUiString). */
  title: string;
  /** Short helper line for the editor, English source. */
  description: string;
  /** A lucide-react-native icon component. */
  icon: LucideIcon;
  /** proFeatures key if this widget is Pro-gated. */
  proFeature?: string;
  /** true => hidden in the default layout. */
  defaultHidden?: boolean;
  /**
   * true => mounting the widget body runs side effects (permission prompts,
   * billable AI calls, mutations). Documentation only as of the edit-mode
   * ghost fix: hidden widgets now ALWAYS render the registry placeholder
   * card rather than the live body, so no ghost can cost the user anything
   * regardless of this flag. Keep setting it on any new widget whose mount
   * isn't read-only — it records the constraint for future surfaces that may
   * want to preview a widget live.
   */
  mountSideEffects?: boolean;
}

/**
 * Canonical default ORDER. This array's order IS the default order.
 * New widgets appended here will auto-appear at the correct position for
 * users who have never customised their layout (resolveOrder handles migration).
 */
export const DASHBOARD_WIDGETS: DashboardWidgetMeta[] = [
  // ── New default four (2026-07-22 dashboard reset) ──────────────────────────
  // These are the ONLY widgets visible out-of-the-box; everything else below
  // is defaultHidden: true and reachable via edit mode / "Add widgets".
  {
    id: 'aiWhisper',
    title: 'Daily insight',
    description: 'Your AI-generated daily money tip based on recent spending.',
    icon: Sparkles,
    defaultHidden: false,
  },
  {
    id: 'categoryBudgets',
    title: 'Category budgets',
    description: 'Per-category spend vs. budget bars for the current month.',
    icon: PieChart,
    defaultHidden: false,
  },
  {
    id: 'netWorth',
    title: 'Net worth',
    description: 'Total wealth across every linked account, updated in real time.',
    icon: Gem,
    defaultHidden: false,
    // Stays Pro-gated — visible for free users means the widget renders its
    // own gated/upsell state, not that net worth data is unlocked for free.
    proFeature: 'netWorth',
  },
  {
    id: 'firstWins',
    title: 'Getting started',
    description: 'Quick-start checklist to help you set up and get the most out of Stash.',
    icon: ListChecks,
    defaultHidden: false,
  },
  // ── Everything else — defaultHidden: true, discoverable via edit mode ─────
  {
    id: 'solonCall',
    title: 'Call Solon',
    description: 'A one-tap voice call with Solon to talk through a purchase before you buy.',
    icon: Phone,
    // No proFeature: gating is runtime via canUseSolonCall (free users get one
    // call in their 7-day window), NOT a static Pro lock that would hide it
    // from exactly the activation cohort we want to reach.
    defaultHidden: true,
  },
  {
    id: 'habitChange',
    title: 'Habit change alerts',
    description: 'A heads-up when your spending in a category jumps above your usual.',
    icon: Activity,
    defaultHidden: true,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'budgetRebalance',
    title: 'Budget rebalance',
    description: 'A proposed budget that fits your real spending while protecting your bills and goals.',
    icon: Scale,
    defaultHidden: true,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'creditCard',
    title: 'Cards',
    description: 'Overview of your credit and debit cards — balances, limits, and utilisation.',
    icon: CreditCard,
    defaultHidden: true,
  },
  {
    id: 'reviewTransactions',
    title: 'Review transactions',
    description: 'Uncategorised or suspicious transactions that need your attention.',
    icon: Inbox,
    defaultHidden: true,
  },
  {
    id: 'topGoal',
    title: 'Top goal',
    description: 'Progress snapshot of your highest-priority savings goal.',
    icon: Target,
    defaultHidden: true,
  },
  {
    id: 'solonFlags',
    title: 'Spending guard',
    description: 'Solon-detected unusual charges and spending anomalies to review.',
    icon: ShieldAlert,
    defaultHidden: true,
  },
  {
    id: 'taxCard',
    title: 'Tax estimate',
    description: 'Real-time estimate of your self-assessment tax based on income and expenses.',
    icon: Landmark,
    defaultHidden: true,
  },
  {
    id: 'monthlyReview',
    title: 'Monthly review',
    description: 'End-of-month income, spend, and net savings summary.',
    icon: CalendarDays,
    defaultHidden: true,
    // MonthlyReviewCardNew's mount effect requests calendar permission and
    // fires a Gemini monthly-audit call — never mount it as a ghost preview.
    mountSideEffects: true,
  },
  {
    id: 'cashflow',
    title: 'Cashflow',
    description: 'Pay-cycle cashflow forecast so you can see what\'s coming before it hits.',
    icon: TrendingUp,
    defaultHidden: true,
    proFeature: 'cashflow',
  },
];

/** The canonical default widget order (derived from DASHBOARD_WIDGETS). */
export const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGETS.map((w) => w.id);

/** Look up a widget's metadata by id. Returns undefined for unknown ids. */
export function getWidgetMeta(id: DashboardWidgetId): DashboardWidgetMeta | undefined {
  return DASHBOARD_WIDGETS.find((w) => w.id === id);
}
