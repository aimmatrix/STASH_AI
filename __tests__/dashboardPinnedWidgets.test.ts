// __tests__/dashboardPinnedWidgets.test.ts
// Invariants for PINNED widgets — dashboard cards that render at a fixed spot
// (today: Family, under the "Your money" header) instead of in the reorderable
// widget stack. The whole design rests on them being hideable but never
// ordered, so these guard both halves of that.
/* eslint-disable import/first */

// lib/dashboardLayout imports lib/supabase (cross-device sync), which
// transitively loads expo-secure-store's native module and crashes under jest.
// This suite only exercises pure functions.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import {
  ALL_WIDGET_IDS,
  AUTOMATIC_WIDGET_IDS,
  DASHBOARD_WIDGETS,
  DEFAULT_WIDGET_ORDER,
  PINNED_WIDGET_IDS,
  defaultHiddenWidgetsForIncomeMode,
  defaultWidgetOrderForIncomeMode,
  getWidgetMeta,
} from '../lib/dashboardWidgets';
import { defaultLayout, resolveOrder, sanitizeHidden } from '../lib/dashboardLayout';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';

describe('pinned widgets', () => {
  // Family is still registered as pinned, but the 2026-09-05 spine pass
  // RETIRED it, so it drops out of PINNED_WIDGET_IDS (and every other derived
  // list) while keeping its registry entry and its DashboardWidgetId. Both
  // halves matter: the customize modal must not offer it, and getWidgetMeta
  // must still resolve for the code paths that render it behind the
  // isFeatureAvailable('family') gate.
  it('keeps family in the registry but out of the pinned group while retired', () => {
    expect(getWidgetMeta('family')?.pinnedSection).toBe(true);
    expect(getWidgetMeta('family')?.retired).toBe(true);
    expect(PINNED_WIDGET_IDS).not.toContain('family');
    expect(ALL_WIDGET_IDS).not.toContain('family');
  });

  it('keeps every pinned id OUT of the order and IN the full registry', () => {
    for (const id of PINNED_WIDGET_IDS) {
      expect(DEFAULT_WIDGET_ORDER).not.toContain(id);
      expect(ALL_WIDGET_IDS).toContain(id);
    }
    expect(ALL_WIDGET_IDS.length).toBe(DEFAULT_WIDGET_ORDER.length + PINNED_WIDGET_IDS.length);
    // Retired, fixedHero AND automatic widgets stay in DASHBOARD_WIDGETS but
    // are excluded from ALL_WIDGET_IDS — that exclusion IS the collapse, and
    // ALL_WIDGET_IDS therefore means "user-EDITABLE ids", not "all live ids".
    // `automatic` joined the predicate on 2026-09-07: habit alerts,
    // recalibration, budget rebalance, the two setup steps (firstWins,
    // incomeModeCatchUp) and transaction review render themselves
    // contextually above the stack, so they are live but never editable.
    // The predicate is restated here on purpose instead of importing
    // isLiveWidget — asserting against isLiveWidget would be a tautology.
    // This line failing is the point: it forces a deliberate decision the
    // next time an exclusion flag is added.
    const editable = DASHBOARD_WIDGETS.filter(
      (w) => w.retired !== true && w.fixedHero !== true && w.automatic !== true,
    );
    expect(ALL_WIDGET_IDS.length).toBe(editable.length);
    expect(ALL_WIDGET_IDS.length).toBeLessThan(DASHBOARD_WIDGETS.length);
    // The automatic surfaces were DEMOTED out of the editor, not deleted:
    // app/(tabs)/index.tsx:3054 renders AUTOMATIC_WIDGET_IDS directly whenever
    // the dashboard is not in edit mode. So the list must stay non-empty (an
    // empty one means the surfaces silently stopped rendering), every id must
    // still resolve, and none may leak back into the editable/orderable lists.
    expect(AUTOMATIC_WIDGET_IDS.length).toBeGreaterThan(0);
    for (const id of AUTOMATIC_WIDGET_IDS) {
      expect(getWidgetMeta(id)).toBeDefined();
      expect(ALL_WIDGET_IDS).not.toContain(id);
      expect(DEFAULT_WIDGET_ORDER).not.toContain(id);
    }
  });

  it('never orders a pinned widget, in any income mode', () => {
    for (const mode of ['salary', 'unset', 'irregular', 'none', null] as const) {
      const order = defaultWidgetOrderForIncomeMode(mode);
      for (const id of PINNED_WIDGET_IDS) expect(order).not.toContain(id);
    }
  });

  it('drops a pinned or retired id that somehow made it into a saved order', () => {
    const saved = ['family' as DashboardWidgetId, ...DEFAULT_WIDGET_ORDER];
    const result = resolveOrder(saved);
    expect(result).toEqual(DEFAULT_WIDGET_ORDER);
  });

  it('keeps a LIVE pinned id in the HIDDEN set (that is how the user hides it)', () => {
    for (const id of PINNED_WIDGET_IDS) {
      expect(sanitizeHidden([id])).toEqual([id]);
    }
    // …and still drops genuinely unknown ids, and retired ones.
    expect(sanitizeHidden(['nope' as DashboardWidgetId, 'family' as DashboardWidgetId]))
      .toEqual([]);
  });

  it('never leaves a retired Family id in the default hidden set', () => {
    for (const mode of ['salary', 'unset', 'irregular', 'none', null] as const) {
      expect(defaultHiddenWidgetsForIncomeMode(mode)).not.toContain('family');
    }
    expect(defaultLayout().hidden).not.toContain('family');
  });
});
