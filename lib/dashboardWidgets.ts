// lib/dashboardWidgets.ts
// Registry of all dashboard widgets — types, metadata, and helpers.
// This is the single source of truth for widget ids, titles, and default order.

import type { LucideIcon } from 'lucide-react-native';
import {
  Activity,
  CalendarDays,
  CreditCard,
  Gem,
  HandCoins,
  Inbox,
  Landmark,
  ListChecks,
  Phone,
  PieChart,
  Scale,
  ShieldAlert,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { effectiveIncomeMode, type IncomeMode } from './incomeMode';

export type DashboardWidgetId =
  | 'aiWhisper'
  | 'solonCall'
  | 'habitChange'
  | 'budgetRebalance'
  | 'firstWins'
  | 'incomeModeCatchUp'
  | 'runway'
  | 'getMoney'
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
  {
    id: 'aiWhisper',
    title: 'Daily insight',
    description: 'Your AI-generated daily money tip based on recent spending.',
    icon: Sparkles,
    defaultHidden: false,
  },
  {
    id: 'solonCall',
    title: 'Call Solon',
    description: 'A one-tap voice call with Solon to talk through a purchase before you buy.',
    icon: Phone,
    // No proFeature: gating is runtime via canUseSolonCall (free users get one
    // call in their 7-day window), NOT a static Pro lock that would hide it
    // from exactly the activation cohort we want to reach.
    defaultHidden: false,
  },
  {
    id: 'habitChange',
    title: 'Habit change alerts',
    description: 'A heads-up when your spending in a category jumps above your usual.',
    icon: Activity,
    defaultHidden: false,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'budgetRebalance',
    title: 'Budget rebalance',
    description: 'A proposed budget that fits your real spending while protecting your bills and goals.',
    icon: Scale,
    defaultHidden: false,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'firstWins',
    title: 'Getting started',
    description: 'Quick-start checklist to help you set up and get the most out of Stash.',
    icon: ListChecks,
    defaultHidden: false,
  },
  {
    id: 'incomeModeCatchUp',
    title: 'How money reaches you',
    description: 'One-time question so Stash stops assuming you get a monthly paycheck.',
    icon: Wallet,
    defaultHidden: false,
  },
  {
    id: 'runway',
    title: 'Making it last',
    description: 'A daily number for a fixed pot of money that has to last until a date.',
    icon: Timer,
    // Never Pro-gated: creating runways is the acquisition hook for users with
    // no income. Only the history/leak analysis is Pro (see lib/proFeatures).
    defaultHidden: false,
  },
  {
    id: 'getMoney',
    title: 'Get money in',
    description: 'Ideas for bringing money in — selling, student support, and side hustles.',
    icon: HandCoins,
    // Self-hides for salaried users and once dismissed; the hub itself stays
    // reachable from Profile either way.
    defaultHidden: false,
  },
  {
    id: 'creditCard',
    title: 'Credit cards',
    description: 'Overview of your credit card balances, limits, and utilisation.',
    icon: CreditCard,
    defaultHidden: false,
  },
  {
    id: 'reviewTransactions',
    title: 'Review transactions',
    description: 'Uncategorised or suspicious transactions that need your attention.',
    icon: Inbox,
    defaultHidden: false,
  },
  {
    id: 'topGoal',
    title: 'Top goal',
    description: 'Progress snapshot of your highest-priority savings goal.',
    icon: Target,
    defaultHidden: false,
  },
  {
    id: 'solonFlags',
    title: 'Spending guard',
    description: 'Solon-detected unusual charges and spending anomalies to review.',
    icon: ShieldAlert,
    defaultHidden: false,
  },
  {
    id: 'taxCard',
    title: 'Tax estimate',
    description: 'Real-time estimate of your self-assessment tax based on income and expenses.',
    icon: Landmark,
    defaultHidden: true,
  },
  {
    id: 'categoryBudgets',
    title: 'Category budgets',
    description: 'Per-category spend vs. budget bars for the current month.',
    icon: PieChart,
    defaultHidden: true,
  },
  {
    id: 'monthlyReview',
    title: 'Monthly review',
    description: 'End-of-month money in, spend, and net savings summary.',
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
  {
    id: 'netWorth',
    title: 'Net worth',
    description: 'Total wealth across every linked account, updated in real time.',
    icon: Gem,
    defaultHidden: true,
    proFeature: 'netWorth',
  },
];

/** The canonical default widget order (derived from DASHBOARD_WIDGETS). */
export const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGETS.map((w) => w.id);

/**
 * The default order for a given income mode.
 *
 * For anyone who does NOT get a salary, "how much can I spend today out of this
 * fixed pot" is the whole question — so the runway widget is promoted to the top
 * slot instead of sitting mid-list behind paycheck-shaped cards. Salary (and
 * 'unset', which resolves to salary) keeps the canonical order untouched, so
 * this can never change what an existing user sees without them answering the
 * income-mode question first.
 *
 * Only affects users who have never customised their layout: resolveOrder()
 * preserves a saved order and merely splices new ids into it.
 */
export function defaultWidgetOrderForIncomeMode(
  mode: IncomeMode | null | undefined,
): DashboardWidgetId[] {
  if (effectiveIncomeMode(mode) === 'salary') return [...DEFAULT_WIDGET_ORDER];
  return ['runway', ...DEFAULT_WIDGET_ORDER.filter((id) => id !== 'runway')];
}

/** Look up a widget's metadata by id. Returns undefined for unknown ids. */
export function getWidgetMeta(id: DashboardWidgetId): DashboardWidgetMeta | undefined {
  return DASHBOARD_WIDGETS.find((w) => w.id === id);
}
