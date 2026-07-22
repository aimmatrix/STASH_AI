// __tests__/dashboardLayout.test.ts
/* eslint-disable import/first */
// Unit tests for the pure functions in lib/dashboardLayout.ts, plus
// applyOneTimeDefaultReset (which DOES touch AsyncStorage + supabase).

// lib/dashboardLayout now imports lib/supabase (cross-device sync), which transitively
// loads expo-secure-store's native module and crashes under jest. Stub it — the pure-function
// suite never touches supabase; supabase.from() intentionally throws here (uncalled/unmocked)
// so fetchRemoteLayout's try/catch resolves to {status:'error'}, i.e. "no known remote layout"
// — exactly what the applyOneTimeDefaultReset tests below want without a full supabase mock.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

// In-memory AsyncStorage mock (same pattern as __tests__/loggingStreak.test.ts) — the pure
// functions above never touch it, but applyOneTimeDefaultReset does.
const mockMemoryStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => { mockMemoryStore.set(k, v); }),
    removeItem: jest.fn(async (k: string) => { mockMemoryStore.delete(k); }),
  },
}));

import {
  applyOneTimeDefaultReset,
  defaultLayout,
  loadDashboardLayout,
  resolveOrder,
  sanitizeHidden,
  saveDashboardLayout,
} from '../lib/dashboardLayout';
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
  // its canonical predecessor in DEFAULT_WIDGET_ORDER, so resolveOrder must
  // auto-place it there for both fresh users (empty saved order) and legacy
  // users whose saved order predates the widget (so it never falls to the
  // bottom of their dashboard). The predecessor is derived from
  // DEFAULT_WIDGET_ORDER itself (not hardcoded) so this test doesn't need
  // updating every time the default widget order changes — as it did in the
  // 2026-07-22 dashboard reset (aiWhisper, categoryBudgets, netWorth,
  // firstWins now lead; solonCall moved to defaultHidden and now follows
  // firstWins).
  it('places solonCall immediately after its canonical predecessor for an empty saved order', () => {
    const result = resolveOrder([]);
    const canonicalSolonIdx = DEFAULT_WIDGET_ORDER.indexOf('solonCall');
    const predecessorId = DEFAULT_WIDGET_ORDER[canonicalSolonIdx - 1];
    const predecessorIdx = result.indexOf(predecessorId);
    const solonIdx = result.indexOf('solonCall');
    expect(predecessorIdx).toBeGreaterThanOrEqual(0);
    expect(solonIdx).toBe(predecessorIdx + 1);
  });

  it('inserts solonCall right after its canonical predecessor for a legacy saved order missing it', () => {
    // Simulate a saved order from before solonCall existed: every canonical id
    // EXCEPT solonCall, in canonical order.
    const legacy = DEFAULT_WIDGET_ORDER.filter(
      (id) => id !== 'solonCall',
    ) as DashboardWidgetId[];
    expect(legacy).not.toContain('solonCall');

    const result = resolveOrder(legacy);
    const canonicalSolonIdx = DEFAULT_WIDGET_ORDER.indexOf('solonCall');
    const predecessorId = DEFAULT_WIDGET_ORDER[canonicalSolonIdx - 1];
    const predecessorIdx = result.indexOf(predecessorId);
    const solonIdx = result.indexOf('solonCall');
    // Reappears in its canonical slot directly after its predecessor, not appended.
    expect(solonIdx).toBe(predecessorIdx + 1);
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

  // 2026-07-22 dashboard reset: the new default-visible set is exactly
  // aiWhisper, categoryBudgets, netWorth, firstWins; everything else is
  // defaultHidden, discoverable via edit mode.
  it('hides exactly the widgets that have defaultHidden === true', () => {
    const layout = defaultLayout();
    const expectedHidden: DashboardWidgetId[] = [
      'solonCall',
      'habitChange',
      'budgetRebalance',
      'creditCard',
      'reviewTransactions',
      'topGoal',
      'solonFlags',
      'taxCard',
      'monthlyReview',
      'cashflow',
    ];
    // Sort both for stable comparison
    expect([...layout.hidden].sort()).toEqual([...expectedHidden].sort());
  });

  it('does NOT hide widgets that have defaultHidden === false or undefined', () => {
    const layout = defaultLayout();
    const shouldBeVisible: DashboardWidgetId[] = [
      'aiWhisper',
      'categoryBudgets',
      'netWorth',
      'firstWins',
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

// ── applyOneTimeDefaultReset (2026-07-22 dashboard reset) ──────────────────────
// Touches AsyncStorage (mocked in-memory above) and supabase (mocked as `{}`, so
// any remote call throws and is caught as {status:'error'} — treated as "no known
// remote layout", never as "confirmed no layout"). Covers the three outcomes:
// 'reset' (existing local layout present), 'fresh' (nothing saved anywhere), and
// 'done' (flag already set — short-circuits before touching storage further).

describe('applyOneTimeDefaultReset', () => {
  const FLAG_PREFIX = 'dashboard_default_reset_2026_07:';

  beforeEach(() => {
    mockMemoryStore.clear();
  });

  it("returns 'reset' and overwrites the local layout when a pre-existing saved layout exists", async () => {
    const userId = 'user-with-existing-layout';
    // Seed an existing (non-default) local layout — e.g. the user customised
    // their order/hidden set before this release.
    const customOrder = [...DEFAULT_WIDGET_ORDER].reverse() as DashboardWidgetId[];
    await saveDashboardLayout(userId, { order: customOrder, hidden: ['aiWhisper'] });

    const outcome = await applyOneTimeDefaultReset(userId);
    expect(outcome).toBe('reset');

    // Local cache is now overwritten with the canonical default layout.
    const after = await loadDashboardLayout(userId);
    expect(after.order).toEqual(DEFAULT_WIDGET_ORDER);
    expect([...after.hidden].sort()).toEqual(
      [...defaultLayout().hidden].sort(),
    );

    // Flag is set so a second call is a no-op.
    expect(mockMemoryStore.get(`${FLAG_PREFIX}${userId}`)).toBe('1');
  });

  it("returns 'done' WITHOUT setting the flag when nothing is local and the remote check fails (retries next launch)", async () => {
    const userId = 'offline-fresh-install';
    // No local v2/v1 key, and supabase is mocked as `{}` so the remote read
    // throws → status 'error'. We can't tell a brand-new user from a fresh
    // install of an existing account, so the flag must stay unset and the
    // whole check must re-run on the next launch.
    const outcome = await applyOneTimeDefaultReset(userId);
    expect(outcome).toBe('done');
    expect(mockMemoryStore.get(`${FLAG_PREFIX}${userId}`)).toBeUndefined();
  });

  it("returns 'fresh' and sets the flag when the remote CONFIRMS no saved layout", async () => {
    const userId = 'brand-new-user';
    // Patch the mocked supabase object so the remote read succeeds with no row.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { supabase } = require('../lib/supabase');
    supabase.from = () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    });
    try {
      const outcome = await applyOneTimeDefaultReset(userId);
      expect(outcome).toBe('fresh');
      expect(mockMemoryStore.get(`${FLAG_PREFIX}${userId}`)).toBe('1');

      // No layout was written — a subsequent load falls through to the default,
      // same as any brand-new user, not because of an explicit reset write.
      const after = await loadDashboardLayout(userId);
      expect(after.order).toEqual(DEFAULT_WIDGET_ORDER);
    } finally {
      delete supabase.from;
    }
  });

  it("returns 'done' immediately when the flag is already set, without re-running", async () => {
    const userId = 'already-handled-user';
    mockMemoryStore.set(`${FLAG_PREFIX}${userId}`, '1');
    // Seed a local layout that would trigger 'reset' if the flag check were
    // skipped — asserts the flag short-circuits before any reset logic runs.
    await saveDashboardLayout(userId, { order: [...DEFAULT_WIDGET_ORDER], hidden: [] });

    const outcome = await applyOneTimeDefaultReset(userId);
    expect(outcome).toBe('done');

    // Layout untouched — still the custom (empty-hidden) layout seeded above,
    // not overwritten with defaultLayout()'s hidden set.
    const after = await loadDashboardLayout(userId);
    expect(after.hidden).toEqual([]);
  });

  it("treats a null userId ('anon') the same as any other user id", async () => {
    const outcome = await applyOneTimeDefaultReset(null);
    expect(outcome).toBe('fresh');
    expect(mockMemoryStore.get(`${FLAG_PREFIX}anon`)).toBe('1');
  });
});
