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
  Repeat,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import { effectiveIncomeMode, type IncomeMode } from './incomeMode';

export type DashboardWidgetId =
  | 'aiWhisper'
  | 'solonCall'
  | 'habitChange'
  | 'recalibrate'
  | 'budgetRebalance'
  | 'firstWins'
  | 'incomeModeCatchUp'
  | 'runway'
  | 'getMoney'
  | 'creditCard'
  | 'reviewTransactions'
  | 'topGoal'
  | 'solonFlags'
  | 'atlasCheckins'
  | 'taxCard'
  | 'categoryBudgets'
  | 'monthlyReview'
  | 'cashflow'
  | 'netWorth'
  | 'family';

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
  /**
   * true => this widget does NOT live in the reorderable widget stack. It
   * renders at a fixed spot elsewhere on the dashboard (today: the Family card,
   * pinned directly under the "Your money" header) and is therefore excluded
   * from the layout ORDER entirely — only its hidden state is user-controlled.
   *
   * Keeping pinned ids out of `order` is what stops the drag-to-reorder stack,
   * `visibleOrder`, and the customize modal's move controls from ever having to
   * special-case them: they simply aren't in the list being ordered. The
   * customize modal reads PINNED_WIDGET_IDS and renders them in their own
   * show/hide group.
   */
  pinnedSection?: boolean;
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
    id: 'runway',
    title: 'Make your money last',
    description: 'A daily number for a fixed pot of money that has to last until a date.',
    icon: Timer,
    // Second in the canonical order: this is the primary hook for students /
    // no-income users, and 'unset' income mode resolves to salary — so it must
    // sit above the fold even for users who never answered the income question.
    // Never Pro-gated: creating runways is the acquisition hook for users with
    // no income. Only the history/leak analysis is Pro (see lib/proFeatures).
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
    description: 'A heads-up when food, going out or similar spend is running above your usual — not a one-off.',
    icon: Activity,
    defaultHidden: false,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'recalibrate',
    // Appears only after 3+ consecutive days over the daily allowance —
    // "the plan is off, not you". Deliberately NOT Pro-gated: it replaces
    // the deleted overspend alert, and charging for the fix to a bad target
    // would keep free users in the guilt loop the alert created.
    title: 'Plan reality check',
    description: 'An offer to adjust your daily plan when it keeps missing real life.',
    icon: SlidersHorizontal,
    defaultHidden: false,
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
    id: 'atlasCheckins',
    title: 'Atlas check-ins',
    description: 'Recurring merchant patterns Atlas spotted and wants to check in on.',
    icon: Repeat,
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
    title: 'What you have',
    description: 'Accounts minus cards, in one number.',
    icon: Gem,
    defaultHidden: true,
    proFeature: 'netWorth',
  },
  {
    id: 'family',
    title: 'Family',
    description: 'Chores, money requests, and spending monitoring for linked family members.',
    icon: Users,
    // Pinned: renders directly under the "Your money" header, not in the widget
    // stack — so it is never part of the order (see pinnedSection above).
    pinnedSection: true,
    // Visible by default, but the card self-gates: users with no family links
    // (and any user whose family tables are unreachable) see nothing at all.
    defaultHidden: false,
  },
];

/** Widgets rendered at a fixed spot on the dashboard — hideable, never ordered. */
export const PINNED_WIDGET_IDS: DashboardWidgetId[] = DASHBOARD_WIDGETS
  .filter((w) => w.pinnedSection === true)
  .map((w) => w.id);

/**
 * The canonical default widget order (derived from DASHBOARD_WIDGETS).
 * This IS the salary / 'unset' order — non-salary modes derive from it via
 * defaultWidgetOrderForIncomeMode() rather than reading this directly.
 *
 * Pinned widgets are deliberately absent: they have no position to order.
 */
export const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGETS
  .filter((w) => w.pinnedSection !== true)
  .map((w) => w.id);

/** Every registered id — ordered stack + pinned. Used to validate stored ids. */
export const ALL_WIDGET_IDS: DashboardWidgetId[] = DASHBOARD_WIDGETS.map((w) => w.id);

/**
 * Widgets that lead the dashboard for a non-salary user, in this order.
 *
 * The fixed hero above the widget stack already shows balance + safe-to-spend,
 * and the "Your money" grid below it ends on the money-score tile and the
 * spending cards — so the mode-aware job here is to put the two income-agnostic
 * answers ("what can I spend out of this pot today" and "what am I saving for")
 * directly under the balance, ahead of everything paycheck-shaped.
 *
 * Net visible sequence for a non-salary user:
 *   balance (hero) → runway → top goal → … → money score tile → spending grid.
 */
export const NON_SALARY_LEAD_WIDGETS: DashboardWidgetId[] = ['runway', 'topGoal'];

/**
 * Widgets whose whole premise is a recurring paycheck. Audited against the
 * registry above:
 *
 *   cashflow      — pay-cycle forecast, keyed off the next payday
 *   taxCard       — self-assessment estimate extrapolated from monthly income
 *   monthlyReview — "money in vs. spend" summary; money-in is the headline
 *
 * (`budgetRebalance` reads monthlyIncome but its output is spending-shaped and
 * still useful at zero income, so it is deliberately NOT in this list. No
 * payday-countdown or upcoming-salary widget exists in the registry — those
 * surfaces live in the hero/profile copy. Dated "next money in" copy follows
 * pay_frequency; paycheck-branded automations still use
 * suppressesPaydayFeatures().
 *
 * For non-salary modes these sink to the bottom of the order; for mode `none`
 * — where there is no income at all to summarise or tax — they are also hidden
 * by default.
 */
export const INCOME_CENTRIC_WIDGETS: DashboardWidgetId[] = [
  'cashflow',
  'taxCard',
  'monthlyReview',
];

/**
 * The default order for a given income mode.
 *
 * Salary (and 'unset', which resolves to salary) keeps the canonical order
 * untouched, so this can never change what an existing user sees before they
 * answer the income-mode question.
 *
 * Only affects users who have never customised their layout: resolveOrder()
 * preserves a saved order and merely splices new ids into it.
 */
export function defaultWidgetOrderForIncomeMode(
  mode: IncomeMode | null | undefined,
): DashboardWidgetId[] {
  if (effectiveIncomeMode(mode) === 'salary') return [...DEFAULT_WIDGET_ORDER];

  const lead = NON_SALARY_LEAD_WIDGETS.filter((id) => DEFAULT_WIDGET_ORDER.includes(id));
  const leadSet = new Set(lead);
  const trailing = DEFAULT_WIDGET_ORDER.filter(
    (id) => !leadSet.has(id) && INCOME_CENTRIC_WIDGETS.includes(id),
  );
  const trailingSet = new Set(trailing);
  const middle = DEFAULT_WIDGET_ORDER.filter(
    (id) => !leadSet.has(id) && !trailingSet.has(id),
  );

  return [...lead, ...middle, ...trailing];
}

/**
 * The default hidden set for a given income mode.
 *
 * Every mode starts from the registry's `defaultHidden` flags. Mode `none` —
 * no income at all — additionally hides the income-centric widgets, so a
 * paycheck-shaped card can never be the first thing a no-income user meets.
 * (Today every INCOME_CENTRIC_WIDGETS entry is already defaultHidden, so this
 * is a no-op in practice; it exists so a future income widget that ships
 * visible-by-default is automatically suppressed for this cohort.)
 */
export function defaultHiddenWidgetsForIncomeMode(
  mode: IncomeMode | null | undefined,
): DashboardWidgetId[] {
  const base = DASHBOARD_WIDGETS.filter((w) => w.defaultHidden === true).map((w) => w.id);
  if (effectiveIncomeMode(mode) !== 'none') return base;
  const seen = new Set(base);
  for (const id of INCOME_CENTRIC_WIDGETS) seen.add(id);
  // Keep registry order so the hidden array is stable across calls. Filtered
  // over ALL ids (not just the ordered ones) so a pinned widget that ships
  // defaultHidden can't be dropped from the hidden set here.
  return ALL_WIDGET_IDS.filter((id) => seen.has(id));
}

/** Look up a widget's metadata by id. Returns undefined for unknown ids. */
export function getWidgetMeta(id: DashboardWidgetId): DashboardWidgetMeta | undefined {
  return DASHBOARD_WIDGETS.find((w) => w.id === id);
}
