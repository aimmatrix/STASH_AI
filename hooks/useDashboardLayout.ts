// hooks/useDashboardLayout.ts
// React hook for reading and mutating the user's dashboard widget layout.
// All mutations are optimistic: state updates immediately, then persist best-effort.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyOneTimeDefaultReset,
  defaultLayout,
  fetchRemoteLayout,
  loadDashboardLayout,
  resolveOrder,
  sanitizeHidden,
  saveDashboardLayout,
  saveRemoteLayout,
} from '../lib/dashboardLayout';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';
import { Analytics } from '../lib/analytics';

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
   * True once the one-time 2026-07-22 default-layout reset has run AND it
   * actually reset an existing user's layout (not a brand-new user, who
   * never had anything to reset). Lets the screen show a one-shot "your
   * dashboard got a refresh" notice.
   */
  wasResetToDefault: boolean;
}

export function useDashboardLayout(userId: string | null): UseDashboardLayout {
  const def = defaultLayout();
  const [order, setOrder] = useState<DashboardWidgetId[]>(def.order);
  const [hiddenArr, setHiddenArr] = useState<DashboardWidgetId[]>(def.hidden);
  const [loading, setLoading] = useState(true);
  const [wasResetToDefault, setWasResetToDefault] = useState(false);

  // Track latest userId so we can re-load when it changes
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  // True once the user has edited the layout since the current load began — used to
  // stop a slower cross-device fetch from clobbering a fresh local edit.
  const dirtyRef = useRef(false);
  // Generation counter so a stale in-flight load (e.g. after userId changes) can't
  // apply its result over a newer load.
  const loadGenRef = useRef(0);

  const load = useCallback(async () => {
    const gen = ++loadGenRef.current;
    dirtyRef.current = false;
    setLoading(true);

    // 0. One-time 2026-07-22 default-layout reset — runs BEFORE the normal
    // load/reconcile below so a reset user's local cache (and best-effort
    // remote copy) are already the new default by the time step 1 reads
    // them. Idempotent via the AsyncStorage flag inside applyOneTimeDefaultReset,
    // so a remounted hook (or userId change) can't re-run it once it has
    // already returned 'reset' or 'fresh' for this user.
    let justReset = false;
    try {
      const outcome = await applyOneTimeDefaultReset(userIdRef.current);
      justReset = outcome === 'reset';
      if (gen === loadGenRef.current) {
        setWasResetToDefault(justReset);
      }
    } catch {
      // best-effort; fall through to the normal load below regardless
    }

    let local = defaultLayout();
    try {
      // 1. Local cache first — instant first paint, works offline.
      local = await loadDashboardLayout(userIdRef.current);
      if (gen === loadGenRef.current) {
        setOrder(local.order);
        setHiddenArr(local.hidden);
      }
    } catch {
      const d = defaultLayout();
      if (gen === loadGenRef.current) {
        setOrder(d.order);
        setHiddenArr(d.hidden);
      }
    } finally {
      if (gen === loadGenRef.current) setLoading(false);
    }

    // 2. Reconcile with the server copy (cross-device). Best-effort, in background.
    const uid = userIdRef.current;
    if (!uid) return;
    if (justReset) {
      // The one-time reset just overwrote local AND (best-effort) remote with
      // the new default. If that remote write failed, pulling remote here
      // would resurrect the pre-reset layout while the "dashboard got a
      // refresh" banner shows — contradicting it and permanently defeating
      // the reset (the flag is already set). The new default is authoritative
      // for this load: push it instead of pulling.
      saveRemoteLayout(uid, local).catch(() => {});
      return;
    }
    try {
      const remote = await fetchRemoteLayout(uid);
      // Drop the result if this load was superseded or the user edited meanwhile.
      if (gen !== loadGenRef.current || dirtyRef.current) return;
      if (remote.status === 'error') {
        // Read FAILED — we do not know whether a server layout exists. Seeding
        // here would overwrite a real saved layout with this device's local
        // (possibly default) one, permanently. Keep local, try again next load.
        return;
      }
      if (remote.layout) {
        setOrder(remote.layout.order);
        setHiddenArr(remote.layout.hidden);
        // Mirror the server layout into the local cache for the next cold start.
        saveDashboardLayout(uid, remote.layout).catch(() => {});
      } else {
        // Confirmed no server layout yet → seed it from local so other devices inherit it.
        saveRemoteLayout(uid, local).catch(() => {});
      }
    } catch {
      // best-effort; local layout already applied
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, userId]); // re-load when userId changes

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
        const next = [...prev];
        [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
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
        const next = [id, ...prev.filter((i) => i !== id)];
        Analytics.dashboardLayoutChanged({ action: 'pin' });
        persist(next, hiddenArr);
        return next;
      });
    },
    [hiddenArr, persist],
  );

  const setOrderList = useCallback(
    (next: DashboardWidgetId[]) => {
      setOrder((prev) => {
        // Only accept a true permutation — guards against a stale/corrupt drag
        // order dropping or duplicating widgets. Same length AND same set.
        if (next.length !== prev.length) return prev;
        const prevSet = new Set(prev);
        if (!next.every((id) => prevSet.has(id))) return prev;
        // No-op if unchanged (avoids a needless persist + analytics event).
        if (next.every((id, i) => id === prev[i])) return prev;
        Analytics.dashboardLayoutChanged({ action: 'reorder' });
        persist(next, hiddenArr);
        return next;
      });
    },
    [hiddenArr, persist],
  );

  const reset = useCallback(() => {
    const d = defaultLayout();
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
    wasResetToDefault,
  };
}
