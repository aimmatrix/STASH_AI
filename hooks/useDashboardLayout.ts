// hooks/useDashboardLayout.ts
// React hook for reading and mutating the user's dashboard widget layout.
// All mutations are optimistic: state updates immediately, then persist best-effort.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  defaultLayout,
  fetchRemoteLayout,
  flushDirtyRemoteLayout,
  loadDashboardLayout,
  resolveOrder,
  sanitizeHidden,
  saveDashboardLayout,
  saveRemoteLayout,
  shouldSuggestModeLayout,
} from '../lib/dashboardLayout';
import { ALL_WIDGET_IDS, arrangeHomeStack, type DashboardWidgetId } from '../lib/dashboardWidgets';
import { effectiveIncomeMode, type IncomeMode } from '../lib/incomeMode';
import { Analytics } from '../lib/analytics';

// ── Legacy Family-card visibility migration ─────────────────────────────────
// The standalone Family card used to hide itself with its own AsyncStorage key
// (written from the card's X and from a Profile toggle, both now gone). The
// merged Family card is the pinned 'family' widget, so that preference has to
// become a hidden-widget entry — otherwise a user who deliberately hid Family
// gets it back on upgrade. Runs at most once per device.
const LEGACY_FAMILY_HIDDEN_KEY = '@stashai:family_card_hidden';
const LEGACY_FAMILY_MONITOR_HIDDEN_KEY = '@stashai:family_monitor_card_hidden';
const FAMILY_WIDGET_MIGRATED_KEY = '@stashai:family_widget_migrated';

export interface UseDashboardLayout {
  /** Full resolved order — every known widget id, in user's preferred sequence. */
  order: DashboardWidgetId[];
  /** Set of currently hidden widget ids. */
  hidden: Set<DashboardWidgetId>;
  /** order filtered to widgets NOT in hidden. */
  visibleOrder: DashboardWidgetId[];
  loading: boolean;
  isHidden: (id: DashboardWidgetId) => boolean;
  /** Optimistically show/hide a widget, then persist. */
  setHidden: (id: DashboardWidgetId, hidden: boolean) => void;
  /** Toggle a widget's hidden state. */
  toggle: (id: DashboardWidgetId) => void;
  /** Move a widget one step up or down in the order, then persist. */
  move: (id: DashboardWidgetId, direction: 'up' | 'down') => void;
  /** Move a widget to the top of the order ("pin"). */
  moveToTop: (id: DashboardWidgetId) => void;
  /**
   * Replace the entire order with a new permutation, persisting once. Used by
   * the live drag-to-reorder gesture, which computes the final order locally
   * (many intermediate swaps in one drag) and commits a single time on drop —
   * so we don't fire a network write per swap the way repeated move() would.
   * No-ops unless `next` is a permutation of the current order (same set/length).
   */
  setOrderList: (next: DashboardWidgetId[]) => void;
  /** Restore the default layout. */
  reset: () => void;
  /** Re-load from AsyncStorage (e.g. after another tab/session saves). */
  reload: () => void;
  /**
   * true when this user has a SAVED layout that predates (or diverges from) the
   * mode-aware default, and that default would actually be different. The
   * dashboard renders a one-time "New layout tuned for you — try it?" card on
   * this; nothing is ever reordered without the user tapping through it.
   */
  suggestModeLayout: boolean;
  /** Accept the suggestion: overwrite the order with the mode-aware default. */
  applyModeLayout: () => void;
}

/**
 * `incomeMode` only affects the DEFAULT layout (non-salary users lead with the
 * runway + top-goal widgets; mode `none` also hides income-centric ones). A
 * user who has customised their layout keeps it verbatim — resolveOrder()
 * preserves a saved order and merely splices new widgets in — and is instead
 * OFFERED the new default via `suggestModeLayout` / `applyModeLayout`.
 */
export function useDashboardLayout(
  userId: string | null,
  incomeMode?: IncomeMode | null,
): UseDashboardLayout {
  const def = defaultLayout(incomeMode);
  const [order, setOrder] = useState<DashboardWidgetId[]>(def.order);
  const [hiddenArr, setHiddenArr] = useState<DashboardWidgetId[]>(def.hidden);
  const [loading, setLoading] = useState(true);
  // Whether the CURRENT order came from a saved layout rather than the defaults.
  // Drives the suggestion card — a user on defaults already has the tuned order.
  const [customized, setCustomized] = useState(false);

  // Track latest userId so we can re-load when it changes
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  // Read inside load()/reset() (which are stable callbacks) rather than closed
  // over, so a late-arriving income mode doesn't need to rebuild them.
  const modeRef = useRef(incomeMode);
  modeRef.current = incomeMode;

  // True once the user has edited the layout since the current load began — used to
  // stop a slower cross-device fetch from clobbering a fresh local edit.
  const dirtyRef = useRef(false);
  // Generation counter so a stale in-flight load (e.g. after userId changes) can't
  // apply its result over a newer load.
  const loadGenRef = useRef(0);
  // dashboard_layout_mode_applied fires at most once per load, and only once the
  // layout SOURCE is settled (a slower remote fetch can turn "defaults" into
  // "saved"), so the was_default flag is never a guess.
  const modeAppliedGenRef = useRef(-1);

  const reportModeApplied = useCallback((gen: number, wasDefault: boolean) => {
    if (modeAppliedGenRef.current === gen) return;
    modeAppliedGenRef.current = gen;
    // Only meaningful for the cohort the mode-aware layout exists for.
    if (effectiveIncomeMode(modeRef.current) === 'salary') return;
    Analytics.dashboardLayoutModeApplied({
      income_mode: effectiveIncomeMode(modeRef.current),
      was_default: wasDefault,
    });
  }, []);

  const load = useCallback(async () => {
    const gen = ++loadGenRef.current;
    dirtyRef.current = false;
    setLoading(true);
    let local = { ...defaultLayout(modeRef.current), customized: false };
    try {
      // 1. Local cache first — instant first paint, works offline.
      local = await loadDashboardLayout(userIdRef.current, modeRef.current);
      if (gen === loadGenRef.current) {
        setOrder(local.order);
        setHiddenArr(local.hidden);
        setCustomized(local.customized);
      }
    } catch {
      const d = defaultLayout(modeRef.current);
      local = { ...d, customized: false };
      if (gen === loadGenRef.current) {
        setOrder(d.order);
        setHiddenArr(d.hidden);
        setCustomized(false);
      }
    } finally {
      if (gen === loadGenRef.current) setLoading(false);
    }

    // 2. Reconcile with the server copy (cross-device). Best-effort, in background.
    const uid = userIdRef.current;
    if (!uid) {
      reportModeApplied(gen, !local.customized);
      return;
    }
    // A dirty record means an earlier remote write failed after all its
    // retries and never landed — local is NEWER than whatever the server
    // has. Re-queue that write now (this is the "next app start" flush a
    // killed process would otherwise never retry), and remember its
    // presence so the reconcile below can't clobber local with a stale
    // remote copy.
    const dirtyLayout = await flushDirtyRemoteLayout(uid);
    try {
      const remote = await fetchRemoteLayout(uid);
      // Drop the result if this load was superseded or the user edited meanwhile.
      if (gen !== loadGenRef.current || dirtyRef.current) return;
      if (remote.status === 'error') {
        // Read FAILED — we do not know whether a server layout exists. Seeding
        // here would overwrite a real saved layout with this device's local
        // (possibly default) one, permanently. Keep local, try again next load.
        reportModeApplied(gen, !local.customized);
        return;
      }
      if (remote.layout) {
        if (dirtyLayout) {
          // Local has an unsynced edit newer than this remote copy. Keep
          // local — the flush kicked off above (or the next persist() call)
          // will overwrite the server once it succeeds.
          reportModeApplied(gen, !local.customized);
          return;
        }
        setOrder(remote.layout.order);
        setHiddenArr(remote.layout.hidden);
        setCustomized(true);
        reportModeApplied(gen, false);
        // Mirror the server layout into the local cache for the next cold start.
        saveDashboardLayout(uid, remote.layout).catch(() => {});
      } else {
        // Confirmed no server layout yet → seed it from a SAVED local layout so
        // other devices inherit it. Never seed the defaults: a server copy reads
        // back as customised forever after, so a default computed from an income
        // mode that hadn't landed yet (a new student still 'unset' → salary) would
        // pin that user to the wrong layout. Other devices derive defaults themselves.
        reportModeApplied(gen, !local.customized);
        if (local.customized) {
          saveRemoteLayout(uid, { order: local.order, hidden: local.hidden }).catch(() => {});
        }
      }
    } catch {
      // best-effort; local layout already applied
      reportModeApplied(gen, !local.customized);
    }
  }, [reportModeApplied]);

  useEffect(() => {
    load();
  }, [load, userId]); // re-load when userId changes

  // The income mode can land AFTER the first load — IncomeModeProvider re-reads
  // it once onboarding's savePlan writes 'irregular' — and until then 'unset'
  // yields the salary default. A user still on defaults must follow the mode
  // that settles, so re-load when the mode's default actually changes. Re-loading
  // (rather than patching state here) also supersedes a load still in flight
  // that was computed from the old mode. A saved layout is left alone; it is
  // offered the new default via suggestModeLayout instead.
  const defaultKey = `${def.order.join(',')}|${def.hidden.join(',')}`;
  const defaultKeyRef = useRef(defaultKey);
  useEffect(() => {
    if (defaultKeyRef.current === defaultKey) return;
    defaultKeyRef.current = defaultKey;
    if (customized || dirtyRef.current) return;
    load();
  }, [defaultKey, customized, load]);

  // Derived Set — cheap to recompute from the small array
  const hidden = useMemo(() => new Set<DashboardWidgetId>(hiddenArr), [hiddenArr]);

  const visibleOrder = useMemo(
    () => order.filter((id) => !hidden.has(id)),
    [order, hidden],
  );

  // Best-effort persist helper — never throws into render. Writes the local cache
  // (instant/offline) AND the server copy (cross-device). Marks the layout dirty so
  // an in-flight cross-device fetch won't overwrite this fresh edit.
  const persist = useCallback(
    (nextOrder: DashboardWidgetId[], nextHidden: DashboardWidgetId[]) => {
      dirtyRef.current = true;
      // Anything we persist is a saved layout from here on — never silently
      // replace it with a mode default on a later load.
      setCustomized(true);
      const layout = { order: nextOrder, hidden: nextHidden };
      saveDashboardLayout(userIdRef.current, layout).catch(() => {
        // best-effort; ignore storage errors
      });
      saveRemoteLayout(userIdRef.current, layout).catch(() => {
        // best-effort; ignore network errors
      });
    },
    [],
  );

  const isHidden = useCallback((id: DashboardWidgetId) => hidden.has(id), [hidden]);

  const setHidden = useCallback(
    (id: DashboardWidgetId, shouldHide: boolean) => {
      setHiddenArr((prev) => {
        const alreadyHidden = prev.includes(id);
        if (alreadyHidden === shouldHide) return prev;
        const next = shouldHide
          ? [...prev, id]
          : prev.filter((h) => h !== id);
        Analytics.dashboardLayoutChanged({ action: shouldHide ? 'hide' : 'show' });
        persist(order, next);
        return next;
      });
    },
    [order, persist],
  );

  const toggle = useCallback(
    (id: DashboardWidgetId) => {
      setHidden(id, !hidden.has(id));
    },
    [hidden, setHidden],
  );

  const move = useCallback(
    (id: DashboardWidgetId, direction: 'up' | 'down') => {
      setOrder((prev) => {
        const idx = prev.indexOf(id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const swapped = [...prev];
        [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
        // The insight, goal and Shopping lists keep their place at the top.
        const next = arrangeHomeStack(swapped);
        if (next.every((i, n) => i === prev[n])) return prev;
        Analytics.dashboardLayoutChanged({ action: direction === 'up' ? 'move_up' : 'move_down' });
        persist(next, hiddenArr);
        return next;
      });
    },
    [hiddenArr, persist],
  );

  const moveToTop = useCallback(
    (id: DashboardWidgetId) => {
      setOrder((prev) => {
        if (!prev.includes(id)) return prev;
        if (prev[0] === id) return prev;
        const next = arrangeHomeStack([id, ...prev.filter((i) => i !== id)]);
        if (next.every((i, n) => i === prev[n])) return prev;
        Analytics.dashboardLayoutChanged({ action: 'pin' });
        persist(next, hiddenArr);
        return next;
      });
    },
    [hiddenArr, persist],
  );

  const setOrderList = useCallback(
    (dragged: DashboardWidgetId[]) => {
      setOrder((prev) => {
        // Only accept a true permutation — guards against a stale/corrupt drag
        // order dropping or duplicating widgets. Same length AND same set.
        if (dragged.length !== prev.length) return prev;
        const prevSet = new Set(prev);
        if (!dragged.every((id) => prevSet.has(id))) return prev;
        // A drag can't move the insight, goal or Shopping lists off the top.
        const next = arrangeHomeStack(dragged);
        // No-op if unchanged (avoids a needless persist + analytics event).
        if (next.every((id, i) => id === prev[i])) return prev;
        Analytics.dashboardLayoutChanged({ action: 'reorder' });
        persist(next, hiddenArr);
        return next;
      });
    },
    [hiddenArr, persist],
  );

  // One-shot legacy migration (see the keys above). Deliberately runs AFTER the
  // first load settles so setHidden persists on top of the user's real layout —
  // local AND remote, so the preference follows them to their other devices.
  // The marker is written before the toggle: a device that already migrated must
  // never re-hide a Family card the user has since chosen to show again.
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (async () => {
      try {
        const done = await AsyncStorage.getItem(FAMILY_WIDGET_MIGRATED_KEY);
        if (done === '1' || cancelled) return;
        const legacy = await AsyncStorage.getItem(LEGACY_FAMILY_HIDDEN_KEY);
        await AsyncStorage.setItem(FAMILY_WIDGET_MIGRATED_KEY, '1');
        AsyncStorage.multiRemove([
          LEGACY_FAMILY_HIDDEN_KEY,
          LEGACY_FAMILY_MONITOR_HIDDEN_KEY,
        ]).catch(() => {});
        if (cancelled) return;
        // 'family' is retired from the registry (cut-to-the-spine); writing it
        // would be sanitised away AND would flip `customized`. Only apply if live.
        if (legacy === '1' && (ALL_WIDGET_IDS as readonly string[]).includes('family')) setHidden('family', true);
      } catch {
        // Best-effort: a storage failure just means the card stays visible.
      }
    })();
    return () => { cancelled = true; };
  }, [loading, setHidden]);

  const reset = useCallback(() => {
    const d = defaultLayout(modeRef.current);
    const nextOrder = resolveOrder(d.order);
    const nextHidden = sanitizeHidden(d.hidden);
    setOrder(nextOrder);
    setHiddenArr(nextHidden);
    Analytics.dashboardLayoutChanged({ action: 'reset' });
    persist(nextOrder, nextHidden);
  }, [persist]);

  const reload = useCallback(() => {
    load();
  }, [load]);

  // Offer (never impose) the mode-aware order to users who already saved one.
  const suggestModeLayout = useMemo(
    () => !loading && shouldSuggestModeLayout({ customized, order, incomeMode }),
    [loading, customized, order, incomeMode],
  );

  const applyModeLayout = useCallback(() => {
    const d = defaultLayout(modeRef.current);
    // resolveOrder keeps the result valid if the registry has moved on; the
    // user's hidden set is THEIRS and is deliberately left alone — this offer
    // is about order only, so accepting it can never make a widget they chose
    // to show disappear.
    const nextOrder = resolveOrder(d.order);
    setOrder(nextOrder);
    Analytics.dashboardLayoutModeApplied({
      income_mode: effectiveIncomeMode(modeRef.current),
      was_default: false,
    });
    Analytics.dashboardLayoutChanged({ action: 'apply_mode_default' });
    persist(nextOrder, hiddenArr);
  }, [hiddenArr, persist]);

  return {
    order,
    hidden,
    visibleOrder,
    loading,
    isHidden,
    setHidden,
    toggle,
    move,
    moveToTop,
    setOrderList,
    reset,
    reload,
    suggestModeLayout,
    applyModeLayout,
  };
}
