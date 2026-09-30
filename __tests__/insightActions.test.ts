/**
 * __tests__/insightActions.test.ts
 *
 * Tests for lib/insightActions.ts (Feature F: Aggregation-to-Action).
 * Covers keyword mapping, precedence, fallback, labels, askSeed, buildAtlasSeed.
 */

import {
  resolveInsightAction,
  buildAtlasSeed,
  buildSubscriptionAlternativeAskSeed,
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

  it('maps subscription audit keywords → open_audit_subscriptions', () => {
    expect(
      resolveInsightAction({ action: 'Audit all active subscriptions' }).type,
    ).toBe('open_audit_subscriptions');
  });

  it('maps "subscription audit" in title → open_audit_subscriptions', () => {
    expect(
      resolveInsightAction({ title: 'Your subscription audit is ready' }).type,
    ).toBe('open_audit_subscriptions');
  });

  it('maps "run a subscription audit" → open_audit_subscriptions', () => {
    expect(
      resolveInsightAction({ action: 'Run a subscription audit now' }).type,
    ).toBe('open_audit_subscriptions');
  });

  it('maps subscription keywords (non-audit) → open_subscriptions', () => {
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

  // C9 (audit 2026-09-29): a bare `pot\b` matched "spot"/"hotspot" and sent a
  // spending insight to Auto-save. Both sides of the word are bounded now.
  it.each([
    'Spot the pattern in your takeaway spending',
    'Your biggest hotspot is Friday night',
    'A sweet spot for eating out is twice a week',
    'Potential to save on food',
    'Depot fees are adding up',
  ])('"%s" is not an auto-save insight', (text) => {
    expect(resolveInsightAction({ action: text }).type).toBe('ask_atlas');
    expect(resolveInsightAction({ title: text, summary: text }).type).toBe('ask_atlas');
  });

  it.each([
    'Move it into a pot',
    'Add money to your Holiday Pot',
    'Set up pots for your bills',
    'Round up to your pot',
  ])('"%s" is an auto-save insight (a real pot)', (text) => {
    expect(resolveInsightAction({ action: text }).type).toBe('open_auto_save');
  });

  it('maps "payday" auto-save pattern → open_auto_save', () => {
    expect(
      resolveInsightAction({ title: 'Payday sweep opportunity' }).type,
    ).toBe('open_auto_save');
  });

  // 2026-06-24: goal insights no longer deep-link into /goals — they hand off to Atlas.
  it('additive goal keyword (create) → ask_atlas (no Goals navigation)', () => {
    expect(
      resolveInsightAction({ action: 'Create a goal for your holiday' }).type,
    ).toBe('ask_atlas');
  });

  it('additive goal keyword (new goal) → ask_atlas (no Goals navigation)', () => {
    expect(
      resolveInsightAction({ action: 'Set a new goal for this year' }).type,
    ).toBe('ask_atlas');
  });

  it('"Review goal funding strategy" → ask_atlas (not open_goals)', () => {
    expect(
      resolveInsightAction({ action: 'Review goal funding strategy' }).type,
    ).toBe('ask_atlas');
  });

  it('"saving" in summary without additive intent → ask_atlas (not open_goals)', () => {
    expect(
      resolveInsightAction({ title: 'Review goal funding strategy', summary: 'You have saving potential.' }).type,
    ).toBe('ask_atlas');
  });

  // 2026-06-24: spending/budget/category insights no longer deep-link into Pots (/spending) —
  // they hand off to Atlas so it can analyse the spend in context.
  it('spending / budget keyword → ask_atlas (no Pots navigation)', () => {
    expect(
      resolveInsightAction({ action: 'See your category spending breakdown' }).type,
    ).toBe('ask_atlas');
  });

  it('"merchant" in summary → ask_atlas (no Pots navigation)', () => {
    expect(
      resolveInsightAction({ summary: 'You spend more at this merchant than average.' }).type,
    ).toBe('ask_atlas');
  });

  // Regression for the exact reported bug: an AI "Review flagged transaction" insight whose
  // summary mentions a category/merchant must go to Atlas, NOT the Pots screen.
  it('"Review flagged transaction" with category text → ask_atlas (not open_spending/Pots)', () => {
    expect(
      resolveInsightAction({
        title: 'Review flagged transaction',
        summary: 'A £42 charge at this merchant looks unusual for your Shopping category.',
        action: 'Review flagged transaction',
      }).type,
    ).toBe('ask_atlas');
  });

  it('maps "Analyse food spending" → ask_atlas', () => {
    expect(
      resolveInsightAction({ action: 'Analyse food spending' }).type,
    ).toBe('ask_atlas');
  });

  it('falls back to ask_atlas for unrecognised text', () => {
    expect(
      resolveInsightAction({ title: 'Great month overall', summary: 'Well done!' }).type,
    ).toBe('ask_atlas');
  });

  it('falls back to ask_atlas for empty input', () => {
    expect(resolveInsightAction({}).type).toBe('ask_atlas');
  });

  // ── Precedence: complaint beats subscription audit ─────────────────────────

  it('complaint keywords beat subscription audit (precedence order)', () => {
    expect(
      resolveInsightAction({
        action: 'Audit subscriptions — you were charged unfair fee',
      }).type,
    ).toBe('draft_complaint');
  });

  // ── Precedence: sub audit beats subscription (via title when action is neutral) ─

  it('sub-audit in title routes to open_audit_subscriptions when action is neutral', () => {
    expect(
      resolveInsightAction({ title: 'Subscription audit due', action: 'View details' }).type,
    ).toBe('open_audit_subscriptions');
  });

  // ── Label resolution ────────────────────────────────────────────────────────

  it('uses insight action text as label when non-empty', () => {
    const result = resolveInsightAction({
      action: 'Check your pot settings',
      title: 'Auto-save opportunity',
    });
    expect(result.label).toBe('Check your pot settings');
  });

  it('falls back to DEFAULT_ACTION_LABEL[ask_atlas] when action is empty (goal insight → Atlas)', () => {
    const result = resolveInsightAction({
      action: '',
      summary: 'You could create a new goal for savings.',
    });
    expect(result.label).toBe(DEFAULT_ACTION_LABEL['ask_atlas']);
  });

  it('falls back to DEFAULT_ACTION_LABEL[ask_atlas] when action is null (spending insight → Atlas)', () => {
    const result = resolveInsightAction({
      action: null,
      title: 'Overspend alert',
    });
    expect(result.label).toBe(DEFAULT_ACTION_LABEL['ask_atlas']);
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
      'open_audit_subscriptions',
      'open_goals',
      'open_audit',
      'open_spending',
    ];
    for (const t of types) {
      expect(DEFAULT_ACTION_LABEL[t]).toBeTruthy();
    }
  });
});

describe('buildAtlasSeed', () => {
  it('food input → contains "food and dining"', () => {
    const seed = buildAtlasSeed('Food spending is high', 'You spent £200 on dining');
    expect(seed).toContain('food and dining');
  });

  it('goal input → contains "savings goals"', () => {
    const seed = buildAtlasSeed('Review goal funding strategy', 'Your saving rate is low');
    expect(seed).toContain('savings goals');
  });

  it('budget/overspend input → contains "biggest leak"', () => {
    const seed = buildAtlasSeed('Budget overspend detected', 'Category spending is up');
    expect(seed).toContain('biggest leak');
  });

  it('subscription input → contains "Audit my subscriptions"', () => {
    const seed = buildAtlasSeed('Streaming subscriptions', 'Recurring costs detected');
    expect(seed).toContain('Audit my subscriptions');
  });

  it('invest/wealth input → contains "financial health"', () => {
    const seed = buildAtlasSeed('Net worth breakdown', 'Invest more to grow wealth');
    expect(seed).toContain('financial health');
  });

  it('generic fallback contains the title', () => {
    const seed = buildAtlasSeed('Excellent financial month', 'You did well');
    expect(seed).toContain('Excellent financial month');
  });

  it('generic fallback truncated at 220 chars', () => {
    const seed = buildAtlasSeed('X'.repeat(150), 'Y'.repeat(150));
    expect(seed.length).toBeLessThanOrEqual(220);
    expect(seed.endsWith('...')).toBe(true);
  });
});

describe('buildSubscriptionAlternativeAskSeed', () => {
  it('builds a richer cancel/refund seed for cut verdicts', () => {
    const seed = buildSubscriptionAlternativeAskSeed({
      merchant: 'Spotify',
      amount: 10.99,
      currencySymbol: '£',
      category: 'Entertainment',
      verdict: 'cut',
      reason: 'You rarely use it.',
    });
    expect(seed).toContain('£10.99/mo');
    expect(seed).toContain('cancel it cleanly');
    expect(seed).toContain("owed a refund");
  });

  it('mentions downgrade and competitor options for renegotiate verdicts', () => {
    const seed = buildSubscriptionAlternativeAskSeed({
      merchant: 'Canva',
      amount: 12.99,
      currencySymbol: '$',
      category: 'Software',
      verdict: 'renegotiate',
      reason: 'A cheaper plan may be enough.',
    });
    expect(seed).toContain('lower this cost');
    expect(seed).toContain('downgrade');
    expect(seed).toContain('competitor');
  });

  it('mentions overlap when duplicate access is suspected', () => {
    const seed = buildSubscriptionAlternativeAskSeed({
      merchant: 'Netflix',
      verdict: 'keep',
      hasDuplicate: true,
    });
    expect(seed).toContain('overlapping or duplicate access');
  });

  it('feeds named cheaper options into the Atlas seed', () => {
    const seed = buildSubscriptionAlternativeAskSeed({
      merchant: 'Spotify',
      amount: 10.99,
      currencySymbol: '£',
      verdict: 'renegotiate',
      alternatives: [{ name: 'YouTube Music', typicalMonthly: 10.99, saving: 1 }],
      nextStep: 'Switch to annual before the 12th.',
    });
    expect(seed).toContain('YouTube Music');
    expect(seed).toContain('Switch to annual before the 12th.');
  });
});
