// __tests__/dashboardLayout.test.ts
/* eslint-disable import/first */
// Unit tests for the pure functions in lib/dashboardLayout.ts.
// These tests do NOT touch AsyncStorage.

// lib/dashboardLayout now imports lib/supabase (cross-device sync), which transitively
// loads expo-secure-store's native module and crashes under jest. Stub it — this suite
// only exercises the pure functions, which never touch supabase.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { defaultLayout, resolveOrder, sanitizeHidden } from '../lib/dashboardLayout';
import { DASHBOARD_WIDGETS, DEFAULT_WIDGET_ORDER } from '../lib/dashboardWidgets';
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
    const partial: DashboardWidgetId[] = ['aiWhisper', 'firstWins', 'categoryBudgets'];
    const result = resolveOrder(partial);
    // Must contain every known id exactly once
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
    for (const id of DEFAULT_WIDGET_ORDER) {
      expect(result).toContain(id);
    }
    // Existing ids must keep their original RELATIVE order (newer canonical
    // widgets may be inserted between them at their canonical position).
    expect(result[0]).toBe('aiWhisper');
    expect(result.indexOf('aiWhisper')).toBeLessThan(result.indexOf('categoryBudgets'));
    expect(result).not.toContain('firstWins');
  });

  it('appends a single missing id in its canonical relative position', () => {
    // Remove 'topGoal' (index 4 in canonical) from the list
    const withoutTopGoal = DEFAULT_WIDGET_ORDER.filter(
      (id) => id !== 'topGoal',
    ) as DashboardWidgetId[];
    const result = resolveOrder(withoutTopGoal);
    // topGoal should reappear right after reviewTransactions (its canonical predecessor)
    const predecessor = DEFAULT_WIDGET_ORDER[DEFAULT_WIDGET_ORDER.indexOf('topGoal') - 1];
    const rtIdx = result.indexOf(predecessor);
    const tgIdx = result.indexOf('topGoal');
    expect(tgIdx).toBe(rtIdx + 1);
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
  });

  it('removes duplicates, keeping the first occurrence', () => {
    const withDupes = [
      'categoryBudgets',
      'aiWhisper',
      'aiWhisper', // duplicate
      'topGoal',
      'categoryBudgets',  // duplicate
    ] as DashboardWidgetId[];
    const result = resolveOrder(withDupes);
    // No duplicates
    const unique = new Set(result);
    expect(unique.size).toBe(result.length);
    // categoryBudgets appears first, then aiWhisper, then topGoal (first-occurrence order)
    expect(result.indexOf('categoryBudgets')).toBeLessThan(result.indexOf('aiWhisper'));
    expect(result.indexOf('aiWhisper')).toBeLessThan(result.indexOf('topGoal'));
  });

  it('handles an empty saved order by returning the full canonical order', () => {
    const result = resolveOrder([]);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  // Canonical head of the default order after the 2026-09-05 spine pass:
  // aiWhisper → solonCall. Runway used to sit between them; it is now the
  // FIXED hero card rendered directly under the balance header for every
  // income mode (fixedHero in lib/dashboardWidgets), so it is not orderable
  // and must never appear in a resolved order.
  it('leads with aiWhisper → solonCall for an empty saved order, with no runway', () => {
    const result = resolveOrder([]);
    const aiIdx = result.indexOf('aiWhisper');
    expect(aiIdx).toBeGreaterThanOrEqual(0);
    expect(result.indexOf('solonCall')).toBe(aiIdx + 1);
    expect(result).not.toContain('runway');
  });

  // The whole point of the spine pass: an ALREADY-CUSTOMISED user gets the
  // collapse with no DASHBOARD_LAYOUT_VERSION bump, because resolveOrder
  // treats a retired id exactly like an unknown one.
  it('drops retired ids from a saved order', () => {
    const retired = DASHBOARD_WIDGETS.filter((w) => w.retired === true).map((w) => w.id);
    expect(retired.length).toBeGreaterThan(0);
    const saved = [...retired, ...DEFAULT_WIDGET_ORDER] as DashboardWidgetId[];
    const result = resolveOrder(saved);
    for (const id of retired) expect(result).not.toContain(id);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  it('inserts solonCall into its canonical slot for a legacy saved order missing it', () => {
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
    const input: DashboardWidgetId[] = ['categoryBudgets', 'topGoal', 'solonCall'];
    const result = sanitizeHidden(input);
    expect(result).toEqual(input);
  });

  it('drops ids not in the registry', () => {
    const input = [
      'categoryBudgets',
      'ghostWidget' as DashboardWidgetId,
      'topGoal',
    ] as DashboardWidgetId[];
    const result = sanitizeHidden(input);
    expect(result).toEqual(['categoryBudgets', 'topGoal']);
  });

  it('deduplicates ids', () => {
    const input: DashboardWidgetId[] = ['categoryBudgets', 'categoryBudgets', 'topGoal'];
    const result = sanitizeHidden(input);
    expect(result).toEqual(['categoryBudgets', 'topGoal']);
  });

  it('returns an empty array for empty input', () => {
    expect(sanitizeHidden([])).toEqual([]);
  });

  it('returns an empty array when all ids are unknown', () => {
    const input = ['oldWidget1', 'oldWidget2'] as unknown as DashboardWidgetId[];
    expect(sanitizeHidden(input)).toEqual([]);
  });

  it('drops retired ids from a saved hidden set', () => {
    const retired = DASHBOARD_WIDGETS.filter((w) => w.retired === true).map((w) => w.id);
    expect(retired.length).toBeGreaterThan(0);
    expect(sanitizeHidden([...retired, 'categoryBudgets'] as DashboardWidgetId[]))
      .toEqual(['categoryBudgets']);
  });

  it('drops the fixed-hero runway id — it can never be hidden', () => {
    expect(sanitizeHidden(['runway'] as DashboardWidgetId[])).toEqual([]);
  });
});

// ── defaultLayout ─────────────────────────────────────────────────────────────

describe('defaultLayout', () => {
  it('returns the canonical widget order', () => {
    const layout = defaultLayout();
    expect(layout.order).toEqual(DEFAULT_WIDGET_ORDER);
  });

  // Runway is the fixed hero card now, rendered unconditionally under the
  // balance header — it must not be in the orderable stack at all.
  it('never puts runway in the default order', () => {
    expect(DEFAULT_WIDGET_ORDER).not.toContain('runway');
    expect(defaultLayout().order).not.toContain('runway');
  });

  it('hides exactly the widgets that have defaultHidden === true', () => {
    const layout = defaultLayout();
    // taxCard / monthlyReview / cashflow / netWorth were all RETIRED by the
    // 2026-09-05 spine pass, so they are out of every derived list including
    // this one. categoryBudgets is the only defaultHidden widget left.
    const expectedHidden: DashboardWidgetId[] = ['categoryBudgets'];
    // Sort both for stable comparison
    expect([...layout.hidden].sort()).toEqual([...expectedHidden].sort());
  });

  it('does NOT hide widgets that have defaultHidden === false or undefined', () => {
    const layout = defaultLayout();
    const shouldBeVisible: DashboardWidgetId[] = [
      'aiWhisper',
      'firstWins',
      'reviewTransactions',
      'topGoal',
      'solonCall',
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

it('keeps automatic interventions out of both ordering and hidden preferences', () => {
    const ids: DashboardWidgetId[] = ['habitChange', 'budgetRebalance', 'recalibrate', 'firstWins', 'incomeModeCatchUp', 'reviewTransactions'];
    const order = resolveOrder(ids);
    for (const id of ids) expect(order).not.toContain(id);
    expect(sanitizeHidden(ids)).toEqual([]);
});
