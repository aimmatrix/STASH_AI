// lib/dashboardWidgets.ts
// Registry of all dashboard widgets — types, metadata, and helpers.
// This is the single source of truth for widget ids, titles, and default order.

import type { LucideIcon } from 'lucide-react-native';
import {
  Activity,
  Bot,
  CalendarDays,
  CreditCard,
  Gem,
  HandCoins,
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
  | 'shoppingLists'
  | 'topGoal'
  | 'stashBot'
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
  /**
   * "Cut to the spine" (2026-09-05). true => this widget is RETIRED: it stays
   * in the registry and in the DashboardWidgetId union (so nothing else in the
   * codebase breaks, and a saved layout referencing it is merely cleaned up
   * rather than treated as corrupt), but it is excluded from EVERY derived
   * list — the default order, the full id set, the pinned group, the
   * income-centric list, and the default-hidden set. resolveOrder() and
   * sanitizeHidden() therefore DROP it out of saved local AND remote layouts,
   * which is how an already-customised user gets the collapse without a
   * DASHBOARD_LAYOUT_VERSION bump.
   *
   * Retired is HIDDEN, not deleted. Nothing here has been proven unused — it
   * has been judged off-thesis for the dashboard's one flagship number
   * (runway). Bring any of these back by deleting the flag once PostHog shows
   * real usage over a fair sample: >=300 MAU and >=8 weeks of feature-stamped
   * events. Do not delete the code before that evidence exists.
   */
  retired?: true;
  /** Contextual alerts/setup steps shown automatically, outside the editor. */
  automatic?: true;
  /**
   * true => the widget renders at a FIXED spot outside the customisable stack
   * and cannot be hidden or reordered (today: runway, the flagship hero card
   * directly under the balance header). Like `retired` it is excluded from
   * every derived list, so a stale saved layout naming it is cleaned up; it
   * differs only in intent — fixed is promoted, retired is demoted.
   */
  fixedHero?: true;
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
    // Pinned: drawn right under the accounts, the second thing on the screen
    // after what you can spend and what you have. Not part of the order; the
    // user can still hide it.
    pinnedSection: true,
    defaultHidden: false,
  },
  {
    id: 'runway',
    fixedHero: true,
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
    // Removed from the dashboard 28 Sep 2026 (owner call). The call itself
    // still opens from Solon flags, Siri and the app-security method setting.
    retired: true,
    title: 'Call Solon',
    description: 'A one-tap voice call with Solon to talk through a purchase before you buy.',
    icon: Phone,
    // No proFeature: gating is runtime via canUseSolonCall (free users get one
    // call, ever), NOT a static Pro lock that would hide it
    // from exactly the activation cohort we want to reach.
    defaultHidden: false,
  },
  {
    id: 'habitChange',
    automatic: true,
    title: 'Habit change alerts',
    description: 'A heads-up when food, going out or similar spend is running above your usual — not a one-off.',
    icon: Activity,
    defaultHidden: false,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'recalibrate',
    automatic: true,
    // Appears only after 3+ consecutive days over the daily allowance —
    // "the plan is off, not you". Deliberately NOT Pro-gated: it replaces
    // the deleted overspend alert, and charging for the fix to a bad target
    // would keep free users in the guilt loop the alert created.
    title: 'Plan reality check',
    description: 'An offer to adjust your plan when it keeps missing real life.',
    icon: SlidersHorizontal,
    defaultHidden: false,
  },
  {
    id: 'budgetRebalance',
    automatic: true,
    title: 'Budget rebalance',
    description: 'A proposed budget that fits your real spending while protecting your bills and goals.',
    icon: Scale,
    defaultHidden: false,
    proFeature: 'moneyPersonality',
  },
  {
    id: 'firstWins',
    // D3 (UK activation, 23 Sep 2026): retired for everyone. A new account's
    // first days stay quiet (one plan card, one number); a five-row setup
    // checklist is the noise that plan removes.
    retired: true,
    automatic: true,
    title: 'Getting started',
    description: 'Quick-start checklist to help you set up and get the most out of Stash.',
    icon: ListChecks,
    defaultHidden: false,
  },
  {
    id: 'incomeModeCatchUp',
    automatic: true,
    title: 'How money reaches you',
    description: 'One-time question so Stash stops assuming you get a monthly paycheck.',
    icon: Wallet,
    defaultHidden: false,
  },
  {
    id: 'getMoney',
    retired: true,
    title: 'Get money in',
    description: 'Ideas for bringing money in — selling, student support, and side hustles.',
    icon: HandCoins,
    // Self-hides for salaried users and once dismissed; the hub itself stays
    // reachable from Profile either way.
    defaultHidden: false,
  },
  {
    id: 'creditCard',
    retired: true,
    title: 'Credit cards',
    description: 'Overview of your credit card balances, limits, and utilisation.',
    icon: CreditCard,
    defaultHidden: false,
  },
  {
    id: 'shoppingLists',
    title: 'Shopping lists',
    description: 'Everyday needs, estimates and priorities with a budget of their own.',
    icon: ListChecks,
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
    id: 'stashBot',
    // Retired 2026-10-22: the card took a full row of the dashboard for one line
    // of mood. Stash Bot stays one tap away in the dock and on the home screen
    // widget; only this card is gone (saved layouts are cleaned up automatically).
    retired: true,
    title: 'Stash Bot',
    description: 'Your money pet, with one thing to do today.',
    icon: Bot,
    defaultHidden: false,
  },
  {
    id: 'solonFlags',
    retired: true,
    title: 'Spending guard',
    description: 'Solon-detected unusual charges and spending anomalies to review.',
    icon: ShieldAlert,
    defaultHidden: false,
  },
  {
    id: 'atlasCheckins',
    retired: true,
    title: 'Atlas check-ins',
    description: 'Recurring merchant patterns Atlas spotted and wants to check in on.',
    icon: Repeat,
    defaultHidden: false,
  },
  {
    id: 'taxCard',
    retired: true,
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
    retired: true,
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
    retired: true,
    title: 'Cashflow',
    description: 'Pay-cycle cashflow forecast so you can see what\'s coming before it hits.',
    icon: TrendingUp,
    defaultHidden: true,
    proFeature: 'cashflow',
  },
  {
    id: 'netWorth',
    retired: true,
    title: 'What you have',
    description: 'Accounts minus cards, in one number.',
    icon: Gem,
    defaultHidden: true,
    proFeature: 'netWorth',
  },
  {
    id: 'family',
    retired: true,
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

/**
 * "Cut to the spine" (2026-09-05) — the single predicate every derived list
 * below filters on.
 *
 * A widget is LIVE unless it is retired (demoted, hidden pending PostHog
 * evidence — see DashboardWidgetMeta.retired) or fixedHero (promoted out of
 * the customisable stack — see DashboardWidgetMeta.fixedHero). Both stay in
 * DASHBOARD_WIDGETS and in the DashboardWidgetId union; they simply never
 * appear in an order, a hidden set, the pinned group, or the customize modal.
 * Because ALL_WIDGET_IDS and DEFAULT_WIDGET_ORDER are what lib/dashboardLayout
 * validates against, sanitizeHidden()/resolveOrder() drop these ids out of
 * already-saved local AND remote layouts with no storage-version bump.
 */
export function isLiveWidget(w: DashboardWidgetMeta): boolean {
  return w.retired !== true && w.fixedHero !== true && w.automatic !== true;
}

/** Widgets rendered at a fixed spot on the dashboard — hideable, never ordered. */
export const PINNED_WIDGET_IDS: DashboardWidgetId[] = DASHBOARD_WIDGETS
  .filter((w) => isLiveWidget(w) && w.pinnedSection === true)
  .map((w) => w.id);

/**
 * The canonical default widget order (derived from DASHBOARD_WIDGETS).
 * This IS the salary / 'unset' order — non-salary modes derive from it via
 * defaultWidgetOrderForIncomeMode() rather than reading this directly.
 *
 * Pinned widgets are deliberately absent: they have no position to order.
 */
export const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGETS
  .filter((w) => isLiveWidget(w) && w.pinnedSection !== true)
  .map((w) => w.id);

/**
 * The head of the home stack, in this order, for everyone: the top goal, then
 * Shopping lists. Budget rebalance is an automatic card, not part of the order;
 * the dashboard draws it between the two so the three read as one group. (The
 * daily insight is pinned above all of this, under the accounts.)
 *
 * The position is fixed where the dashboard DRAWS the stack and when the editor
 * saves a drag or a move, so nothing can pull the group apart. A saved layout is
 * never rewritten behind the user's back (see lib/dashboardLayout.resolveOrder);
 * it is simply drawn with this head first. Hiding a card is still the user's
 * call; only its place is not.
 */
export const HOME_STACK_LEAD: DashboardWidgetId[] = ['topGoal', 'shoppingLists'];

/** Puts the goal group first, in its fixed order; the rest keep their order. */
export function arrangeHomeStack(order: DashboardWidgetId[]): DashboardWidgetId[] {
  const lead = HOME_STACK_LEAD.filter((id) => order.includes(id));
  const leadSet = new Set(lead);
  return [...lead, ...order.filter((id) => !leadSet.has(id))];
}

/** Every registered id — ordered stack + pinned. Used to validate stored ids. */
export const ALL_WIDGET_IDS: DashboardWidgetId[] = DASHBOARD_WIDGETS
  .filter(isLiveWidget)
  .map((w) => w.id);

/**
 * Widgets that lead the dashboard for a non-salary user, in this order.
 *
 * The fixed hero above the widget stack shows balance + safe-to-spend and, as
 * of the 2026-09-05 spine pass, the runway card ("days of money left") pinned
 * directly beneath it for EVERY income mode. Runway is therefore no longer
 * listed here — it is always first, for everyone, and is not orderable at all
 * (fixedHero). What is left for the mode-aware pass is the second
 * income-agnostic answer, "what am I saving for".
 *
 * Net visible sequence for a non-salary user:
 *   balance (hero) → runway (fixed) → top goal → … → spending grid.
 *
 * Filtered against DEFAULT_WIDGET_ORDER so a retired/fixed id can never
 * reappear here by accident.
 */
export const NON_SALARY_LEAD_WIDGETS: DashboardWidgetId[] = (
  ['topGoal'] as DashboardWidgetId[]
).filter((id) => DEFAULT_WIDGET_ORDER.includes(id));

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
 *
 * As of the 2026-09-05 spine pass all three are RETIRED, so this list filters
 * down to empty and the sink/hide passes are no-ops. It is kept (rather than
 * deleted) so that un-retiring any of them restores the mode-aware handling
 * automatically, and so a future income-shaped widget has a home.
 */
export const INCOME_CENTRIC_WIDGETS: DashboardWidgetId[] = (
  ['cashflow', 'taxCard', 'monthlyReview'] as DashboardWidgetId[]
).filter((id) => DEFAULT_WIDGET_ORDER.includes(id));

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
  const base = DASHBOARD_WIDGETS
    .filter((w) => isLiveWidget(w) && w.defaultHidden === true)
    .map((w) => w.id);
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

export const AUTOMATIC_WIDGET_IDS = DASHBOARD_WIDGETS.filter(w => w.automatic && !w.retired).map(w => w.id);
