/**
 * __tests__/insightActions.test.ts
 *
 * Tests for lib/insightActions.ts (Feature F: Aggregation-to-Action).
 * ≥10 assertions covering keyword mapping, precedence, fallback, labels, askSeed.
 */

import {
  resolveInsightAction,
  DEFAULT_ACTION_LABEL,
  type InsightActionType,
} from '../lib/insightActions';

describe('resolveInsightAction', () => {
  // ── Keyword family mapping ─────────────────────────────────────────────────

  it('maps complaint keywords → draft_complaint', () => {
    expect(
      resolveInsightAction({ action: 'You were charged twice' }).type,
    ).toBe('draft_complaint');
  });

  it('maps "refund" in summary → draft_complaint', () => {
    expect(
      resolveInsightAction({ summary: 'You may be owed a refund on this charge.' }).type,
    ).toBe('draft_complaint');
  });

  it('maps "unauthorised" in title → draft_complaint', () => {
    expect(
      resolveInsightAction({ title: 'Unauthorised charge detected' }).type,
    ).toBe('draft_complaint');
  });

  it('maps subscription keywords → open_subscriptions', () => {
    expect(
      resolveInsightAction({ action: 'Review your streaming subscriptions' }).type,
    ).toBe('open_subscriptions');
  });

  it('maps "recurring" in summary → open_subscriptions', () => {
    expect(
      resolveInsightAction({ summary: 'You have recurring payments you might not need.' }).type,
    ).toBe('open_subscriptions');
  });

  it('maps round-up / auto-save keyword → open_auto_save', () => {
    expect(
      resolveInsightAction({ action: 'Turn on round-ups to save effortlessly' }).type,
    ).toBe('open_auto_save');
  });

  it('maps "payday" auto-save pattern → open_auto_save', () => {
    expect(
      resolveInsightAction({ title: 'Payday sweep opportunity' }).type,
    ).toBe('open_auto_save');
  });

  it('maps "goal" keywords → open_goals', () => {
    expect(
      resolveInsightAction({ summary: 'You could be saving up towards a goal.' }).type,
    ).toBe('open_goals');
  });

  it('maps "sinking fund" → open_goals', () => {
    expect(
      resolveInsightAction({ action: 'Create a sinking fund for annual costs' }).type,
    ).toBe('open_goals');
  });

  it('maps spending / budget keyword → open_spending', () => {
    expect(
      resolveInsightAction({ action: 'See your category spending breakdown' }).type,
    ).toBe('open_spending');
  });

  it('maps "merchant" in summary → open_spending', () => {
    expect(
      resolveInsightAction({ summary: 'You spend more at this merchant than average.' }).type,
    ).toBe('open_spending');
  });

  it('falls back to ask_atlas for unrecognised text', () => {
    expect(
      resolveInsightAction({ title: 'Great month overall', summary: 'Well done!' }).type,
    ).toBe('ask_atlas');
  });

  it('falls back to ask_atlas for empty input', () => {
    expect(resolveInsightAction({}).type).toBe('ask_atlas');
  });

  // ── Precedence: complaint beats subscription ────────────────────────────────

  it('complaint keywords beat subscription keywords (precedence order)', () => {
    expect(
      resolveInsightAction({
        action: 'Cancel this subscription — you were charged unfair fee',
      }).type,
    ).toBe('draft_complaint');
  });

  // ── Label resolution ────────────────────────────────────────────────────────

  it('uses insight action text as label when non-empty', () => {
    const result = resolveInsightAction({
      action: 'Check your pot settings',
      title: 'Auto-save opportunity',
    });
    expect(result.label).toBe('Check your pot settings');
  });

  it('falls back to DEFAULT_ACTION_LABEL when action is empty', () => {
    const result = resolveInsightAction({
      action: '',
      summary: 'You could create a savings goal.',
    });
    expect(result.label).toBe(DEFAULT_ACTION_LABEL['open_goals']);
  });

  it('falls back to DEFAULT_ACTION_LABEL when action is null', () => {
    const result = resolveInsightAction({
      action: null,
      title: 'Overspend alert',
    });
    expect(result.label).toBe(DEFAULT_ACTION_LABEL['open_spending']);
  });

  // ── askSeed ─────────────────────────────────────────────────────────────────

  it('askSeed is present for ask_atlas type', () => {
    const result = resolveInsightAction({ title: 'Great month', summary: 'You saved more this month.' });
    expect(result.askSeed).toBeTruthy();
    expect(typeof result.askSeed).toBe('string');
  });

  it('askSeed is truncated to ≤200 chars', () => {
    const longTitle = 'A'.repeat(100);
    const longSummary = 'B'.repeat(200);
    const result = resolveInsightAction({ title: longTitle, summary: longSummary });
    expect(result.askSeed!.length).toBeLessThanOrEqual(200);
  });

  it('askSeed ends with ellipsis when truncated', () => {
    const longTitle = 'A'.repeat(100);
    const longSummary = 'B'.repeat(200);
    const result = resolveInsightAction({ title: longTitle, summary: longSummary });
    expect(result.askSeed!.endsWith('...')).toBe(true);
  });

  // ── DEFAULT_ACTION_LABEL completeness ──────────────────────────────────────

  it('DEFAULT_ACTION_LABEL covers all InsightActionType values', () => {
    const types: InsightActionType[] = [
      'ask_atlas',
      'draft_complaint',
      'open_auto_save',
      'open_subscriptions',
      'open_goals',
      'open_audit',
      'open_spending',
    ];
    for (const t of types) {
      expect(DEFAULT_ACTION_LABEL[t]).toBeTruthy();
    }
  });
});
