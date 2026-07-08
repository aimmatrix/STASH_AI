// __tests__/dashboardLayout.test.ts
/* eslint-disable import/first */
// Unit tests for the pure functions in lib/dashboardLayout.ts.
// These tests do NOT touch AsyncStorage.

// lib/dashboardLayout now imports lib/supabase (cross-device sync), which transitively
// loads expo-secure-store's native module and crashes under jest. Stub it — this suite
// only exercises the pure functions, which never touch supabase.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { defaultLayout, resolveOrder, sanitizeHidden } from '../lib/dashboardLayout';
import { DEFAULT_WIDGET_ORDER } from '../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';

// ── resolveOrder ──────────────────────────────────────────────────────────────

describe('resolveOrder', () => {
  it('returns the full canonical order when given the canonical order', () => {
    const result = resolveOrder([...DEFAULT_WIDGET_ORDER]);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  it('drops ids that are not in the registry', () => {
    const input: DashboardWidgetId[] = [
      'aiWhisper',
      'staleWidget' as DashboardWidgetId, // unknown / removed
      'topGoal',
    ];
    const result = resolveOrder(input);
    expect(result).not.toContain('staleWidget');
    // Still has the known ones in input order
    expect(result.indexOf('aiWhisper')).toBeLessThan(result.indexOf('topGoal'));
  });

  it('preserves user order for known ids', () => {
    // Reverse the full order — known ids should stay reversed, then missing ones appended
    const reversed = [...DEFAULT_WIDGET_ORDER].reverse() as DashboardWidgetId[];
    const result = resolveOrder(reversed);
    // The result starts with the reversed known list then…
    // but since they are ALL known, it should just be the reversed list
    // (no missing ids to append)
    expect(result).toEqual(reversed);
  });

  it('appends missing registry ids that are absent from saved order', () => {
    // Give only 3 ids from the beginning of the canon list
    const partial: DashboardWidgetId[] = ['aiWhisper', 'firstWins', 'creditCard'];
    const result = resolveOrder(partial);
    // Must contain every known id exactly once
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
    for (const id of DEFAULT_WIDGET_ORDER) {
      expect(result).toContain(id);
    }
    // Existing ids must keep their original RELATIVE order (newer canonical
    // widgets may be inserted between them at their canonical position).
    expect(result[0]).toBe('aiWhisper');
    expect(result.indexOf('aiWhisper')).toBeLessThan(result.indexOf('firstWins'));
    expect(result.indexOf('firstWins')).toBeLessThan(result.indexOf('creditCard'));
  });

  it('appends a single missing id in its canonical relative position', () => {
    // Remove 'topGoal' (index 4 in canonical) from the list
    const withoutTopGoal = DEFAULT_WIDGET_ORDER.filter(
      (id) => id !== 'topGoal',
    ) as DashboardWidgetId[];
    const result = resolveOrder(withoutTopGoal);
    // topGoal should reappear right after reviewTransactions (its canonical predecessor)
    const rtIdx = result.indexOf('reviewTransactions');
    const tgIdx = result.indexOf('topGoal');
    expect(tgIdx).toBe(rtIdx + 1);
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
  });

  it('removes duplicates, keeping the first occurrence', () => {
    const withDupes = [
      'cashflow',
      'aiWhisper',
      'aiWhisper', // duplicate
      'topGoal',
      'cashflow',  // duplicate
    ] as DashboardWidgetId[];
    const result = resolveOrder(withDupes);
    // No duplicates
    const unique = new Set(result);
    expect(unique.size).toBe(result.length);
    // cashflow appears first, then aiWhisper, then topGoal (in first-occurrence order)
    expect(result.indexOf('cashflow')).toBeLessThan(result.indexOf('aiWhisper'));
    expect(result.indexOf('aiWhisper')).toBeLessThan(result.indexOf('topGoal'));
  });

  it('handles an empty saved order by returning the full canonical order', () => {
    const result = resolveOrder([]);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  // The Solon dashboard call card (added 2026-06-29) sits immediately after
  // aiWhisper in the canonical order, so resolveOrder must auto-place it there
  // for both fresh users (empty saved order) and legacy users whose saved order
  // predates the widget (so it never falls to the bottom of their dashboard).
  it('places solonCall immediately after aiWhisper for an empty saved order', () => {
    const result = resolveOrder([]);
    const aiIdx = result.indexOf('aiWhisper');
    const solonIdx = result.indexOf('solonCall');
    expect(aiIdx).toBeGreaterThanOrEqual(0);
    expect(solonIdx).toBe(aiIdx + 1);
  });

  it('inserts solonCall right after aiWhisper for a legacy saved order missing it', () => {
    // Simulate a saved order from before solonCall existed: every canonical id
    // EXCEPT solonCall, in canonical order.
    const legacy = DEFAULT_WIDGET_ORDER.filter(
      (id) => id !== 'solonCall',
    ) as DashboardWidgetId[];
    expect(legacy).not.toContain('solonCall');

    const result = resolveOrder(legacy);
    const aiIdx = result.indexOf('aiWhisper');
    const solonIdx = result.indexOf('solonCall');
    // Reappears in its canonical slot directly after aiWhisper, not appended.
    expect(solonIdx).toBe(aiIdx + 1);
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
  });
});

// ── sanitizeHidden ────────────────────────────────────────────────────────────

describe('sanitizeHidden', () => {
  it('passes through valid hidden ids unchanged', () => {
    const input: DashboardWidgetId[] = ['cashflow', 'netWorth', 'categoryBudgets'];
    const result = sanitizeHidden(input);
    expect(result).toEqual(input);
  });

  it('drops ids not in the registry', () => {
    const input = [
      'cashflow',
      'ghostWidget' as DashboardWidgetId,
      'netWorth',
    ] as DashboardWidgetId[];
    const result = sanitizeHidden(input);
    expect(result).toEqual(['cashflow', 'netWorth']);
  });

  it('deduplicates ids', () => {
    const input: DashboardWidgetId[] = ['cashflow', 'cashflow', 'netWorth'];
    const result = sanitizeHidden(input);
    expect(result).toEqual(['cashflow', 'netWorth']);
  });

  it('returns an empty array for empty input', () => {
    expect(sanitizeHidden([])).toEqual([]);
  });

  it('returns an empty array when all ids are unknown', () => {
    const input = ['oldWidget1', 'oldWidget2'] as unknown as DashboardWidgetId[];
    expect(sanitizeHidden(input)).toEqual([]);
  });
});

// ── defaultLayout ─────────────────────────────────────────────────────────────

describe('defaultLayout', () => {
  it('returns the canonical widget order', () => {
    const layout = defaultLayout();
    expect(layout.order).toEqual(DEFAULT_WIDGET_ORDER);
  });

  it('hides exactly the widgets that have defaultHidden === true', () => {
    const layout = defaultLayout();
    const expectedHidden: DashboardWidgetId[] = [
      'taxCard',
      'categoryBudgets',
      'monthlyReview',
      'cashflow',
      'netWorth',
    ];
    // Sort both for stable comparison
    expect([...layout.hidden].sort()).toEqual([...expectedHidden].sort());
  });

  it('does NOT hide widgets that have defaultHidden === false or undefined', () => {
    const layout = defaultLayout();
    const shouldBeVisible: DashboardWidgetId[] = [
      'aiWhisper',
      'firstWins',
      'creditCard',
      'reviewTransactions',
      'topGoal',
      'solonFlags',
    ];
    for (const id of shouldBeVisible) {
      expect(layout.hidden).not.toContain(id);
    }
  });

  it('returns a fresh copy each call (no shared mutable state)', () => {
    const a = defaultLayout();
    const b = defaultLayout();
    a.hidden.push('aiWhisper');
    expect(b.hidden).not.toContain('aiWhisper');
  });
});
