/**
 * lib/operantConditioning.ts
 *
 * Operant-conditioning engine for STASH's behavioural psychology.
 * PURE — no React, no IO, no imports. Fully unit-testable.
 *
 * The app already had the *mechanisms* scattered everywhere (streaks, haptics,
 * celebrations, reminders that cancel on action, Solon flags, loss-framed pushes).
 * This module is the single place that NAMES them — it maps the user's real money
 * behaviour onto B. F. Skinner's three operant levers and produces the copy the
 * app uses to reinforce the right habits:
 *
 *   • POSITIVE reinforcement — ADD a reward after a desired action (a streak, a
 *     win, a celebration) so the behaviour repeats.
 *   • NEGATIVE reinforcement — REMOVE an aversive stimulus (a nagging reminder, a
 *     red warning) when the user does the right thing, so acting feels like relief.
 *   • PUNISHMENT — surface the natural COST of an undesired action (overspending)
 *     so it happens less. STASH keeps this GENTLE: loss-framing and plain numbers,
 *     never shaming — the users who most need this are often financially stressed.
 *
 * Why an app even needs reinforcement (Kahneman, Thinking, Fast and Slow):
 *   "In the economy of action, effort is a cost ... Laziness is built deep into
 *    our nature." Every good money habit — logging, saving, staying on budget —
 *    costs effort, so System 2 resists it. Reinforcement schedules are how you
 *    tip that cost/benefit balance back toward the habit.
 *
 * Added 2026-06-24.
 */

export type ReinforcementType = 'positive' | 'negative' | 'punishment';

// ── Accent tokens (mirror the app's dark-surface palette) ─────────────────────
// Emerald = reward, Sky = relief, Amber = gentle cost (NOT red — red reads as
// punishment-by-shame, which we explicitly avoid).
export const POSITIVE_ACCENT = '#10B981';
export const NEGATIVE_ACCENT = '#38BDF8';
export const PUNISHMENT_ACCENT = '#F59E0B';

/** Static, user-independent explanation of each lever (for the explainer card). */
export const REINFORCEMENT_EXPLAINERS: Record<
  ReinforcementType,
  { label: string; principle: string; howStashUses: string; accent: string }
> = {
  positive: {
    label: 'Positive reinforcement',
    principle: 'Add a reward after you do the right thing, so you do it again.',
    howStashUses: 'Streaks, wins and small celebrations when you log, save or stay on budget.',
    accent: POSITIVE_ACCENT,
  },
  negative: {
    label: 'Negative reinforcement',
    principle: 'Take away something annoying when you act, so acting feels like relief.',
    howStashUses: 'Reminders and red warnings switch off the moment you log or categorise.',
    accent: NEGATIVE_ACCENT,
  },
  punishment: {
    label: 'Punishment — the gentle kind',
    principle: 'See the real cost of a slip, so the next one is easier to skip.',
    howStashUses: 'We show what an overspend actually costs you — never guilt, just the number.',
    accent: PUNISHMENT_ACCENT,
  },
};

// ── Inputs / outputs ──────────────────────────────────────────────────────────

export interface BehaviorState {
  /** Current live logging streak in days (0 if broken). */
  loggingStreakDays: number;
  /** Uncategorised / flagged transactions waiting for review (>0 ⇒ a nag is live). */
  reviewQueueCount: number;
  /** Today's remaining safe-to-spend (can be 0 when the day is overspent).
   *  Optional — omit on surfaces that don't compute it (e.g. the Money Profile screen). */
  safeToSpendToday?: number;
  /** Today's full daily allowance — the denominator for "cost in days" framing. Optional. */
  dailyBudget?: number;
  /** How much this week's spend exceeds the weekly budget (0 if under or no budget). Optional. */
  weeklyOverspend?: number;
  /** Name of the user's top goal, for loss-framing ("slower toward Tokyo Trip"). */
  topGoalName?: string | null;
  /** The user's #1 budget-tripper (from their money personality) — a real, screen-local
   *  punishment example when live overspend numbers aren't available. */
  topOverspendTrigger?: string | null;
  /** App money formatter (keeps the engine pure + locale-correct). e.g. n => "£20". */
  formatMoney: (amount: number) => string;
}

export interface Reinforcement {
  type: ReinforcementType;
  /** true = drawn from the user's REAL current behaviour; false = an illustrative
   *  teaching example shown when the user has no live signal of that type. */
  active: boolean;
  label: string;
  /** Punchy, data-driven line the user reads. */
  headline: string;
  /** One line explaining the mechanism underneath. */
  detail: string;
  accent: string;
  /** Machine key for analytics / debugging. */
  signal: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function days(n: number): string {
  return `${n} day${n === 1 ? '' : 's'}`;
}

function costInDays(amount: number, dailyBudget?: number): number {
  if (!dailyBudget || dailyBudget <= 0 || amount <= 0) return 0;
  return Math.max(1, Math.round(amount / dailyBudget));
}

// ── Per-lever builders ────────────────────────────────────────────────────────

function buildPositive(s: BehaviorState): Reinforcement {
  const base = { type: 'positive' as const, label: REINFORCEMENT_EXPLAINERS.positive.label, accent: POSITIVE_ACCENT };
  if (s.loggingStreakDays >= 2) {
    return {
      ...base,
      active: true,
      signal: 'logging_streak',
      headline: `🔥 ${s.loggingStreakDays}-day logging streak — the habit is forming.`,
      detail: 'Each log lands a small win, so your brain wants to come back tomorrow.',
    };
  }
  if (s.loggingStreakDays === 1) {
    return {
      ...base,
      active: true,
      signal: 'logging_streak',
      headline: 'You logged today — day one of a new streak.',
      detail: 'Do it again tomorrow and the reward starts to compound.',
    };
  }
  return {
    ...base,
    active: false,
    signal: 'logging_streak',
    headline: 'Log one expense to start a streak.',
    detail: 'Small, visible wins are what make a habit stick.',
  };
}

function buildNegative(s: BehaviorState): Reinforcement {
  const base = { type: 'negative' as const, label: REINFORCEMENT_EXPLAINERS.negative.label, accent: NEGATIVE_ACCENT };
  if (s.reviewQueueCount > 0) {
    const n = s.reviewQueueCount;
    return {
      ...base,
      active: true,
      signal: 'review_queue',
      headline: `Clear your ${n} flagged item${n === 1 ? '' : 's'} and the reminders switch off.`,
      detail: 'Acting makes the nagging stop — and relief is its own reward.',
    };
  }
  if (s.loggingStreakDays >= 1) {
    return {
      ...base,
      active: true,
      signal: 'reminders_silent',
      headline: 'You stayed on top of it, so the daily reminders stay silent.',
      detail: 'When doing the habit removes the nagging, you keep doing the habit.',
    };
  }
  return {
    ...base,
    active: false,
    signal: 'reminders_silent',
    headline: "Log today and tomorrow evening's reminder never fires.",
    detail: 'The quickest way to silence the nudges is simply to act.',
  };
}

function buildPunishment(s: BehaviorState): Reinforcement {
  const base = { type: 'punishment' as const, label: REINFORCEMENT_EXPLAINERS.punishment.label, accent: PUNISHMENT_ACCENT };
  const over = s.weeklyOverspend ?? 0;
  if (over > 0) {
    const cost = s.formatMoney(over);
    const d = costInDays(over, s.dailyBudget);
    const tail = d > 0 ? ` — about ${days(d)} of your limit` : '';
    const goalTail = s.topGoalName ? ` That's slower progress toward ${s.topGoalName}.` : '';
    return {
      ...base,
      active: true,
      signal: 'over_budget',
      headline: `You're spending ${cost} faster than planned this week${tail}.`,
      detail: `Seeing the real cost up front makes the next impulse easier to skip.${goalTail}`,
    };
  }
  if (s.safeToSpendToday != null && s.safeToSpendToday <= 0) {
    return {
      ...base,
      active: true,
      signal: 'allowance_spent',
      headline: "Today's limit is spent — back tomorrow.",
      detail: 'A clean stop now protects the rest of your week.',
    };
  }
  if (s.topOverspendTrigger) {
    return {
      ...base,
      active: true,
      signal: 'overspend_trigger',
      headline: `Your biggest budget-tripper: ${s.topOverspendTrigger}.`,
      detail: 'Stash shows what a slip there costs the moment it happens — no guilt, just the number — so it’s easier to skip.',
    };
  }
  const sample = 20;
  const d = costInDays(sample, s.dailyBudget);
  const tail = d > 0 ? ` — roughly ${days(d)} of your daily budget` : '';
  return {
    ...base,
    active: false,
    signal: 'loss_preview',
    headline: `A ${s.formatMoney(sample)} impulse buy costs more than it looks${tail}.`,
    detail: "Stash shows the cost up front — no guilt, just the number — so it's easier to skip.",
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Classifies the user's current behaviour into all three operant levers.
 * Always returns exactly three reinforcements (positive, negative, punishment),
 * in that order, so the explainer can teach each lever every time — using the
 * user's real data where a live signal exists, and an illustrative example where
 * it doesn't (`active: false`).
 */
export function deriveReinforcements(state: BehaviorState): Reinforcement[] {
  return [buildPositive(state), buildNegative(state), buildPunishment(state)];
}

/** Discrete behavioural events the rest of the app can emit. */
export type BehaviorEvent =
  | 'transaction_logged'
  | 'goal_contribution'
  | 'streak_milestone'
  | 'impulse_skipped'
  | 'review_queue_cleared'
  | 'reminder_silenced'
  | 'budget_exceeded';

/**
 * Maps a discrete behavioural event to the operant lever it belongs to — the hook
 * other surfaces (notifications, Atlas grounding, haptics) can use to respond
 * consistently instead of re-deciding the psychology each time.
 */
export function reinforcementTypeForEvent(event: BehaviorEvent): ReinforcementType {
  switch (event) {
    case 'transaction_logged':
    case 'goal_contribution':
    case 'streak_milestone':
    case 'impulse_skipped':
      return 'positive';
    case 'review_queue_cleared':
    case 'reminder_silenced':
      return 'negative';
    case 'budget_exceeded':
      return 'punishment';
  }
}
