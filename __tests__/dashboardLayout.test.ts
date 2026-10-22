// __tests__/dashboardLayout.test.ts
/* eslint-disable import/first */
// Unit tests for the pure functions in lib/dashboardLayout.ts.
// These tests do NOT touch AsyncStorage.

// lib/dashboardLayout now imports lib/supabase (cross-device sync), which transitively
// loads expo-secure-store's native module and crashes under jest. Stub it — this suite
// only exercises the pure functions, which never touch supabase.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { defaultLayout, resolveOrder, sanitizeHidden } from '../lib/dashboardLayout';
import { arrangeHomeStack, DASHBOARD_WIDGETS, DEFAULT_WIDGET_ORDER, HOME_STACK_LEAD, PINNED_WIDGET_IDS } from '../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';

// ── resolveOrder ──────────────────────────────────────────────────────────────

describe('resolveOrder', () => {
  it('returns the full canonical order when given the canonical order', () => {
    const result = resolveOrder([...DEFAULT_WIDGET_ORDER]);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  it('drops ids that are not in the registry', () => {
    const input: DashboardWidgetId[] = [
      'shoppingLists',
      'staleWidget' as DashboardWidgetId, // unknown / removed
      'topGoal',
    ];
    const result = resolveOrder(input);
    expect(result).not.toContain('staleWidget');
    // Still has the known ones in input order
    expect(result.indexOf('shoppingLists')).toBeLessThan(result.indexOf('topGoal'));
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
    const partial: DashboardWidgetId[] = ['shoppingLists', 'firstWins', 'categoryBudgets'];
    const result = resolveOrder(partial);
    // Must contain every known id exactly once
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
    for (const id of DEFAULT_WIDGET_ORDER) {
      expect(result).toContain(id);
    }
    // Existing ids must keep their original RELATIVE order (newer canonical
    // widgets may be inserted between them at their canonical position).
    expect(result[0]).toBe('shoppingLists');
    expect(result.indexOf('shoppingLists')).toBeLessThan(result.indexOf('categoryBudgets'));
    expect(result).not.toContain('firstWins');
  });

  it('appends a single missing id in its canonical relative position', () => {
    // Remove 'topGoal' (index 4 in canonical) from the list
    const withoutTopGoal = DEFAULT_WIDGET_ORDER.filter(
      (id) => id !== 'topGoal',
    ) as DashboardWidgetId[];
    const result = resolveOrder(withoutTopGoal);
    // topGoal should reappear right after its canonical predecessor
    const predecessor = DEFAULT_WIDGET_ORDER[DEFAULT_WIDGET_ORDER.indexOf('topGoal') - 1];
    const rtIdx = result.indexOf(predecessor);
    const tgIdx = result.indexOf('topGoal');
    expect(tgIdx).toBe(rtIdx + 1);
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
  });

  it('removes duplicates, keeping the first occurrence', () => {
    const withDupes = [
      'categoryBudgets',
      'shoppingLists',
      'shoppingLists', // duplicate
      'topGoal',
      'categoryBudgets',  // duplicate
    ] as DashboardWidgetId[];
    const result = resolveOrder(withDupes);
    // No duplicates
    const unique = new Set(result);
    expect(unique.size).toBe(result.length);
    // categoryBudgets appears first, then shoppingLists, then topGoal (first-occurrence order)
    expect(result.indexOf('categoryBudgets')).toBeLessThan(result.indexOf('shoppingLists'));
    expect(result.indexOf('shoppingLists')).toBeLessThan(result.indexOf('topGoal'));
  });

  it('handles an empty saved order by returning the full canonical order', () => {
    const result = resolveOrder([]);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  // Runway is the FIXED hero card rendered directly under the balance header
  // for every income mode (fixedHero in lib/dashboardWidgets), so it is not
  // orderable and must never appear in a resolved order. solonCall was retired
  // from the dashboard on 2026-09-28.
  it('keeps the pinned insight out of the order, with no runway or solonCall', () => {
    const result = resolveOrder([]);
    expect(result).not.toContain('aiWhisper');
    expect(result).not.toContain('runway');
    expect(result).not.toContain('solonCall');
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

  // The Stash Bot mood card took a whole dashboard row for one line (2026-10-22).
  // A user whose saved layout still lists it must not get it back.
  it('removes the retired Stash Bot card from an already-saved layout', () => {
    expect(DASHBOARD_WIDGETS.find((w) => w.id === 'stashBot')?.retired).toBe(true);
    expect(DEFAULT_WIDGET_ORDER).not.toContain('stashBot');
    const saved = ['stashBot', ...DEFAULT_WIDGET_ORDER] as DashboardWidgetId[];
    expect(resolveOrder(saved)).not.toContain('stashBot');
    expect(sanitizeHidden(['stashBot'] as DashboardWidgetId[])).not.toContain('stashBot');
  });

  it('inserts a newer widget into its canonical slot for a legacy saved order missing it', () => {
    // Simulate a saved order from before the second canonical widget existed:
    // every canonical id EXCEPT that one, in canonical order.
    const added = DEFAULT_WIDGET_ORDER[1];
    const legacy = DEFAULT_WIDGET_ORDER.filter((id) => id !== added) as DashboardWidgetId[];
    expect(legacy).not.toContain(added);

    const result = resolveOrder(legacy);
    // Reappears in its canonical slot, not appended.
    expect(result.indexOf(added)).toBe(1);
    expect(result.length).toBe(DEFAULT_WIDGET_ORDER.length);
  });
});

// ── sanitizeHidden ────────────────────────────────────────────────────────────

describe('sanitizeHidden', () => {
  it('passes through valid hidden ids unchanged', () => {
    const input: DashboardWidgetId[] = ['categoryBudgets', 'topGoal', 'aiWhisper'];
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
    const ids: DashboardWidgetId[] = ['habitChange', 'budgetRebalance', 'recalibrate', 'firstWins', 'incomeModeCatchUp'];
    const order = resolveOrder(ids);
    for (const id of ids) expect(order).not.toContain(id);
    expect(sanitizeHidden(ids)).toEqual([]);
});

it('cleans the removed reviewTransactions widget out of a saved layout', () => {
    // A layout saved before the review queue was deleted still names it; the id
    // is in no registry list any more, so it drops like any unknown id.
    const stale = ['aiWhisper', 'reviewTransactions', 'topGoal'] as unknown as DashboardWidgetId[];
    expect(resolveOrder(stale)).not.toContain('reviewTransactions');
    expect(sanitizeHidden(stale)).not.toContain('reviewTransactions');
});

// ── arrangeHomeStack ─────────────────────────────────────────────────────────

describe('arrangeHomeStack', () => {
  it('puts the goal and shopping lists first, in that order, and keeps the rest', () => {
    const scrambled: DashboardWidgetId[] = ['categoryBudgets', 'shoppingLists', 'topGoal'];
    expect(arrangeHomeStack(scrambled)).toEqual(['topGoal', 'shoppingLists', 'categoryBudgets']);
  });

  it('keeps the rest in the order it was given', () => {
    const order = ['categoryBudgets', 'shoppingLists', 'cashflow', 'topGoal'] as DashboardWidgetId[];
    expect(arrangeHomeStack(order)).toEqual(['topGoal', 'shoppingLists', 'categoryBudgets', 'cashflow']);
  });

  it('does not invent a card the order does not have', () => {
    expect(arrangeHomeStack(['categoryBudgets', 'shoppingLists'])).toEqual(['shoppingLists', 'categoryBudgets']);
  });

  it('leaves the insight out of the group: it is pinned under the accounts instead', () => {
    expect(HOME_STACK_LEAD).toEqual(['topGoal', 'shoppingLists']);
    expect(PINNED_WIDGET_IDS).toContain('aiWhisper');
    expect(DEFAULT_WIDGET_ORDER).not.toContain('aiWhisper');
  });
});
