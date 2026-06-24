/**
 * __tests__/operantConditioning.test.ts
 *
 * Tests for lib/operantConditioning.ts — the operant-conditioning engine.
 * Covers all three levers (positive / negative / punishment), the active-vs-
 * illustrative fallback, gentle loss-framing math, and the event mapping.
 */

import {
  deriveReinforcements,
  reinforcementTypeForEvent,
  REINFORCEMENT_EXPLAINERS,
  type BehaviorState,
} from '../lib/operantConditioning';

const fmt = (n: number) => `£${n}`;

function state(overrides: Partial<BehaviorState> = {}): BehaviorState {
  return {
    loggingStreakDays: 0,
    reviewQueueCount: 0,
    safeToSpendToday: 50,
    dailyBudget: 10,
    weeklyOverspend: 0,
    topGoalName: null,
    formatMoney: fmt,
    ...overrides,
  };
}

describe('deriveReinforcements', () => {
  it('always returns exactly three levers in order positive, negative, punishment', () => {
    const r = deriveReinforcements(state());
    expect(r).toHaveLength(3);
    expect(r.map((x) => x.type)).toEqual(['positive', 'negative', 'punishment']);
  });

  // ── Positive ────────────────────────────────────────────────────────────────

  it('positive: a multi-day streak is active and shows the day count', () => {
    const p = deriveReinforcements(state({ loggingStreakDays: 5 }))[0];
    expect(p.active).toBe(true);
    expect(p.headline).toContain('5-day');
    expect(p.signal).toBe('logging_streak');
  });

  it('positive: a 1-day streak is active with the day-one message', () => {
    const p = deriveReinforcements(state({ loggingStreakDays: 1 }))[0];
    expect(p.active).toBe(true);
    expect(p.headline.toLowerCase()).toContain('day one');
  });

  it('positive: no streak falls back to an illustrative example (active=false)', () => {
    const p = deriveReinforcements(state({ loggingStreakDays: 0 }))[0];
    expect(p.active).toBe(false);
    expect(p.headline.toLowerCase()).toContain('start a streak');
  });

  // ── Negative ────────────────────────────────────────────────────────────────

  it('negative: a live review queue is active and names the count', () => {
    const n = deriveReinforcements(state({ reviewQueueCount: 3 }))[1];
    expect(n.active).toBe(true);
    expect(n.headline).toContain('3 flagged items');
    expect(n.signal).toBe('review_queue');
  });

  it('negative: a single flagged item is not pluralised', () => {
    const n = deriveReinforcements(state({ reviewQueueCount: 1 }))[1];
    expect(n.headline).toContain('1 flagged item');
    expect(n.headline).not.toContain('1 flagged items');
  });

  it('negative: a clean queue + active streak frames the silence as the reward', () => {
    const n = deriveReinforcements(state({ reviewQueueCount: 0, loggingStreakDays: 4 }))[1];
    expect(n.active).toBe(true);
    expect(n.signal).toBe('reminders_silent');
    expect(n.headline.toLowerCase()).toContain('silent');
  });

  it('negative: no streak + clean queue falls back to illustrative (active=false)', () => {
    const n = deriveReinforcements(state({ reviewQueueCount: 0, loggingStreakDays: 0 }))[1];
    expect(n.active).toBe(false);
  });

  // ── Punishment (gentle loss-framing) ─────────────────────────────────────────

  it('punishment: weekly overspend is active, shows the amount and days-of-allowance', () => {
    const pun = deriveReinforcements(state({ weeklyOverspend: 30, dailyBudget: 10 }))[2];
    expect(pun.active).toBe(true);
    expect(pun.signal).toBe('over_budget');
    expect(pun.headline).toContain('£30');
    expect(pun.headline).toContain('3 days'); // 30 / 10 = 3 days of allowance
  });

  it('punishment: overspend weaves in the top goal name when present', () => {
    const pun = deriveReinforcements(
      state({ weeklyOverspend: 20, dailyBudget: 10, topGoalName: 'Tokyo Trip' }),
    )[2];
    expect(pun.detail).toContain('Tokyo Trip');
  });

  it('punishment: exhausted daily allowance (no weekly overspend) is active', () => {
    const pun = deriveReinforcements(state({ weeklyOverspend: 0, safeToSpendToday: 0 }))[2];
    expect(pun.active).toBe(true);
    expect(pun.signal).toBe('allowance_spent');
  });

  it('punishment: doing fine shows an illustrative loss-preview (active=false), never shaming', () => {
    const pun = deriveReinforcements(state({ weeklyOverspend: 0, safeToSpendToday: 40 }))[2];
    expect(pun.active).toBe(false);
    expect(pun.signal).toBe('loss_preview');
    expect(pun.headline).toContain('£20');
    expect(pun.detail.toLowerCase()).toContain('no guilt');
  });

  it('punishment: rounds the cost-in-days and floors at 1 day for tiny overspends', () => {
    // 4 over a 10/day budget rounds to "0" naively → must floor to 1 day.
    const pun = deriveReinforcements(state({ weeklyOverspend: 4, dailyBudget: 10 }))[2];
    expect(pun.headline).toContain('1 day');
    expect(pun.headline).not.toContain('0 day');
  });

  it('punishment: omits the days tail safely when dailyBudget is 0', () => {
    const pun = deriveReinforcements(state({ weeklyOverspend: 25, dailyBudget: 0 }))[2];
    expect(pun.active).toBe(true);
    expect(pun.headline).toContain('£25');
    expect(pun.headline).not.toContain('day'); // no divide-by-zero garbage
  });

  it('punishment: uses the personality overspend-trigger as a real example when no live overspend', () => {
    const pun = deriveReinforcements(
      state({ weeklyOverspend: 0, topOverspendTrigger: 'Weekend takeaways' }),
    )[2];
    expect(pun.active).toBe(true);
    expect(pun.signal).toBe('overspend_trigger');
    expect(pun.headline).toContain('Weekend takeaways');
  });

  it('punishment: a live weekly overspend still beats the personality trigger', () => {
    const pun = deriveReinforcements(
      state({ weeklyOverspend: 30, dailyBudget: 10, topOverspendTrigger: 'Weekend takeaways' }),
    )[2];
    expect(pun.signal).toBe('over_budget');
  });

  it('punishment: with no signals at all, falls back to the illustrative loss-preview', () => {
    const pun = deriveReinforcements(
      state({ weeklyOverspend: undefined, safeToSpendToday: undefined, dailyBudget: undefined, topOverspendTrigger: null }),
    )[2];
    expect(pun.active).toBe(false);
    expect(pun.signal).toBe('loss_preview');
  });

  // ── Content sanity ───────────────────────────────────────────────────────────

  it('every reinforcement carries a label, headline, detail, accent and signal', () => {
    for (const r of deriveReinforcements(state({ loggingStreakDays: 3, reviewQueueCount: 2, weeklyOverspend: 15 }))) {
      expect(r.label).toBeTruthy();
      expect(r.headline).toBeTruthy();
      expect(r.detail).toBeTruthy();
      expect(r.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(r.signal).toBeTruthy();
    }
  });

  it('labels match the static explainer labels', () => {
    const r = deriveReinforcements(state());
    expect(r[0].label).toBe(REINFORCEMENT_EXPLAINERS.positive.label);
    expect(r[1].label).toBe(REINFORCEMENT_EXPLAINERS.negative.label);
    expect(r[2].label).toBe(REINFORCEMENT_EXPLAINERS.punishment.label);
  });
});

describe('reinforcementTypeForEvent', () => {
  it('maps desired actions to positive', () => {
    expect(reinforcementTypeForEvent('transaction_logged')).toBe('positive');
    expect(reinforcementTypeForEvent('goal_contribution')).toBe('positive');
    expect(reinforcementTypeForEvent('streak_milestone')).toBe('positive');
    expect(reinforcementTypeForEvent('impulse_skipped')).toBe('positive');
  });

  it('maps aversive-stimulus removal to negative', () => {
    expect(reinforcementTypeForEvent('review_queue_cleared')).toBe('negative');
    expect(reinforcementTypeForEvent('reminder_silenced')).toBe('negative');
  });

  it('maps undesired behaviour to punishment', () => {
    expect(reinforcementTypeForEvent('budget_exceeded')).toBe('punishment');
  });
});
