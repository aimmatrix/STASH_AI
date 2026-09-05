// lib/dashboardLayout.ts
// Persistence and ordering logic for the customisable dashboard layout.
// Pure functions (resolveOrder, sanitizeHidden, defaultLayout) are kept side-effect-free
// so they can be unit-tested without mocking AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import {
  ALL_WIDGET_IDS,
  DEFAULT_WIDGET_ORDER,
  defaultHiddenWidgetsForIncomeMode,
  defaultWidgetOrderForIncomeMode,
} from './dashboardWidgets';
import { effectiveIncomeMode } from './incomeMode';
import type { DashboardWidgetId } from './dashboardWidgets';
import type { IncomeMode } from './incomeMode';

export interface DashboardLayout {
  order: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
}

export const DASHBOARD_LAYOUT_VERSION = 2;

function storageKey(userId: string | null): string {
  return `dashboard_layout_v${DASHBOARD_LAYOUT_VERSION}:${userId ?? 'anon'}`;
}

// v1 key — read once by the migration path in loadDashboardLayout so an
// existing user's local customizations survive the v1→v2 bump (the bump only
// changed the DEFAULT hidden set for new users; saved layouts carry over).
function legacyV1StorageKey(userId: string | null): string {
  return `dashboard_layout_v1:${userId ?? 'anon'}`;
}

/**
 * The set of all currently LIVE widget ids — the ordered stack PLUS the pinned
 * widgets. sanitizeHidden validates against this (a pinned widget can be
 * hidden), while resolveOrder only ever grows the order from
 * DEFAULT_WIDGET_ORDER, which excludes pinned ids by construction.
 *
 * "Cut to the spine" (2026-09-05): ALL_WIDGET_IDS and DEFAULT_WIDGET_ORDER now
 * exclude retired and fixedHero widgets (see lib/dashboardWidgets.ts), so both
 * sanitizeHidden and resolveOrder DROP those ids from an already-saved layout —
 * local AND the remote profiles.dashboard_layout copy, which is run through the
 * same two functions on read. That is deliberately how existing customised
 * users inherit the collapse, and it is why DASHBOARD_LAYOUT_VERSION does NOT
 * need bumping: the saved payload stays valid, it just loses ids that no longer
 * render. Un-retiring a widget puts it back into both sets, and resolveOrder
 * splices it into its canonical slot on the next load.
 */
const REGISTRY_IDS = new Set<DashboardWidgetId>(ALL_WIDGET_IDS);

/**
 * Ids that may appear in the ORDER. Pinned widgets are excluded, so a stored
 * order that somehow contains one (hand-edited profile row, future rollback)
 * is cleaned up on load instead of leaving a phantom slot in the drag stack.
 */
const ORDERABLE_IDS = new Set<DashboardWidgetId>(DEFAULT_WIDGET_ORDER);

/**
 * resolveOrder — pure, no side effects.
 *
 * Returns a full, valid ordered list of every orderable widget id:
 * 1. Start from savedOrder.
 * 2. DROP ids that are no longer orderable (stale / removed / pinned widgets).
 * 3. Remove any duplicates (keep first occurrence).
 * 4. APPEND any registry ids that are missing from the saved order, inserted in their
 *    canonical position relative to the other already-placed widgets.
 *    This means newly added widgets appear automatically in the right place.
 */
export function resolveOrder(savedOrder: DashboardWidgetId[]): DashboardWidgetId[] {
  // Step 1 + 2 + 3: filter to known ids and deduplicate
  const seen = new Set<DashboardWidgetId>();
  const filtered: DashboardWidgetId[] = [];
  for (const id of savedOrder) {
    if (ORDERABLE_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      filtered.push(id);
    }
  }

  // Step 4: insert missing registry ids at their canonical position.
  // We walk the canonical DEFAULT_WIDGET_ORDER and splice each missing id
  // after the last already-placed id that precedes it canonically.
  const result = [...filtered];
  for (let ci = 0; ci < DEFAULT_WIDGET_ORDER.length; ci++) {
    const canonicalId = DEFAULT_WIDGET_ORDER[ci];
    if (seen.has(canonicalId)) continue; // already in result

    // Find the canonical predecessor: the closest id before ci that IS in result.
    // Insert the missing id right after that predecessor.
    let insertAfterIndex = -1;
    for (let cj = ci - 1; cj >= 0; cj--) {
      const pred = DEFAULT_WIDGET_ORDER[cj];
      const idx = result.indexOf(pred);
      if (idx !== -1) {
        insertAfterIndex = idx;
        break;
      }
    }

    result.splice(insertAfterIndex + 1, 0, canonicalId);
    seen.add(canonicalId);
  }

  return result;
}

/**
 * sanitizeHidden — pure, no side effects.
 *
 * Drops any hidden ids that are no longer in the widget registry.
 * Also deduplicates.
 */
export function sanitizeHidden(savedHidden: DashboardWidgetId[]): DashboardWidgetId[] {
  const seen = new Set<DashboardWidgetId>();
  const result: DashboardWidgetId[] = [];
  for (const id of savedHidden) {
    if (REGISTRY_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * defaultLayout — pure, no side effects.
 *
 * Returns the out-of-box layout: canonical order, widgets with defaultHidden===true hidden.
 *
 * `incomeMode` tunes both the ORDER (non-salary users lead with runway + top
 * goal) and the HIDDEN set (mode `none` also hides income-centric widgets).
 * Omit it and the canonical salary layout stands — every existing call site is
 * unaffected.
 */
export function defaultLayout(incomeMode?: IncomeMode | null): DashboardLayout {
  return {
    order: defaultWidgetOrderForIncomeMode(incomeMode),
    hidden: defaultHiddenWidgetsForIncomeMode(incomeMode),
  };
}

/**
 * isModeDefaultOrder — pure.
 *
 * True when `order` already equals the mode-aware default. Used to decide
 * whether re-applying the default would change anything at all.
 */
export function isModeDefaultOrder(
  order: DashboardWidgetId[],
  incomeMode?: IncomeMode | null,
): boolean {
  const target = defaultWidgetOrderForIncomeMode(incomeMode);
  return order.length === target.length && order.every((id, i) => id === target[i]);
}

/**
 * shouldSuggestModeLayout — pure.
 *
 * A customised layout is NEVER reordered behind the user's back. Instead, when
 * a non-salary user has a saved layout that differs from the layout we'd have
 * given them, the dashboard offers a one-time "try it?" card. This decides
 * whether that card has anything to offer.
 *
 * `customized` must be true only when a saved layout was actually found —
 * seeding the offer off a default layout would suggest the layout the user is
 * already looking at.
 */
export function shouldSuggestModeLayout(opts: {
  customized: boolean;
  order: DashboardWidgetId[];
  incomeMode?: IncomeMode | null;
}): boolean {
  if (!opts.customized) return false;
  if (effectiveIncomeMode(opts.incomeMode) === 'salary') return false;
  return !isModeDefaultOrder(opts.order, opts.incomeMode);
}

/** A loaded layout plus whether it came from a saved copy or from the defaults. */
export interface LoadedDashboardLayout extends DashboardLayout {
  /**
   * true => a saved layout was found and used (the user has customised, or at
   * least persisted, a layout). false => these are the mode-aware defaults.
   * Corrupt stored JSON counts as NOT customised: we fell back to defaults.
   */
  customized: boolean;
}

/**
 * loadDashboardLayout — async, reads from AsyncStorage.
 *
 * Returns defaultLayout() if no saved layout is found or if the stored JSON is corrupt.
 * Always calls resolveOrder + sanitizeHidden so the layout is valid even after a widget
 * registry change (e.g. new widget added in a future app version).
 */
export async function loadDashboardLayout(
  userId: string | null,
  incomeMode?: IncomeMode | null,
): Promise<LoadedDashboardLayout> {
  try {
    let raw = await AsyncStorage.getItem(storageKey(userId));

    // v1 → v2 migration: the version bump changed the storage key, so an
    // existing user's saved layout lives under the old key. Carry it over
    // (verbatim — resolveOrder/sanitizeHidden never re-apply defaultHidden)
    // instead of silently resetting them to the new defaults.
    if (!raw) {
      const legacy = await AsyncStorage.getItem(legacyV1StorageKey(userId));
      if (legacy) {
        raw = legacy;
        AsyncStorage.setItem(storageKey(userId), legacy).catch(() => {});
        AsyncStorage.removeItem(legacyV1StorageKey(userId)).catch(() => {});
      }
    }

    if (!raw) return { ...defaultLayout(incomeMode), customized: false };

    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Array.isArray((parsed as { order?: unknown }).order) ||
      !Array.isArray((parsed as { hidden?: unknown }).hidden)
    ) {
      return { ...defaultLayout(incomeMode), customized: false };
    }

    const candidate = parsed as { order: unknown[]; hidden: unknown[] };
    const order = resolveOrder(candidate.order as DashboardWidgetId[]);
    const hidden = sanitizeHidden(candidate.hidden as DashboardWidgetId[]);
    return { order, hidden, customized: true };
  } catch {
    return { ...defaultLayout(incomeMode), customized: false };
  }
}

/**
 * saveDashboardLayout — async, writes to AsyncStorage.
 *
 * hidden is serialised as an array so the stored shape is JSON-portable.
 */
export async function saveDashboardLayout(
  userId: string | null,
  layout: DashboardLayout,
): Promise<void> {
  const payload = JSON.stringify({ order: layout.order, hidden: layout.hidden });
  await AsyncStorage.setItem(storageKey(userId), payload);
}

// ── Cross-device sync (profiles.dashboard_layout) ───────────────────────────────
// AsyncStorage above is the instant, offline-first local cache. The functions below
// mirror the layout to the user's profile row so it follows them to a new device /
// reinstall. They are best-effort and never throw — local storage stays authoritative
// if the network or column is unavailable.

function isLayoutShape(v: unknown): v is { order: unknown[]; hidden: unknown[] } {
  return (
    typeof v === 'object' &&
    v !== null &&
    Array.isArray((v as { order?: unknown }).order) &&
    Array.isArray((v as { hidden?: unknown }).hidden)
  );
}

export type RemoteLayoutResult =
  | { status: 'ok'; layout: DashboardLayout | null }
  | { status: 'error' };

/**
 * fetchRemoteLayout — reads the layout from profiles.dashboard_layout (cross-device).
 *
 * Distinguishes "read succeeded, no layout saved yet" ({status:'ok', layout:null})
 * from "read FAILED" ({status:'error'}). The caller must only seed the server
 * copy from local on the former — treating a transient read error as "no server
 * layout" and then writing local defaults over it would permanently destroy the
 * user's saved cross-device layout. Always runs resolveOrder + sanitizeHidden so
 * a value written by an older or newer app version is migrated to a valid layout
 * for this build.
 */
export async function fetchRemoteLayout(userId: string | null): Promise<RemoteLayoutResult> {
  if (!userId) return { status: 'ok', layout: null };
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('dashboard_layout')
      .eq('id', userId)
      .maybeSingle();
    if (error) return { status: 'error' };
    const raw = (data as { dashboard_layout?: unknown } | null)?.dashboard_layout;
    if (!isLayoutShape(raw)) return { status: 'ok', layout: null };
    return {
      status: 'ok',
      layout: {
        order: resolveOrder(raw.order as DashboardWidgetId[]),
        hidden: sanitizeHidden(raw.hidden as DashboardWidgetId[]),
      },
    };
  } catch {
    return { status: 'error' };
  }
}

// ── Reliable remote sync: retry + "dirty" fallback ──────────────────────────
// A bare fire-and-forget write (the old behaviour) silently drops a failed
// sync: the layout looks saved on THIS device but never reaches the profile
// row, so another device/reinstall never sees it. saveRemoteLayout now:
//   1. Retries a failed write up to 2 more times with backoff (1s, 5s).
//   2. Collapses concurrent calls to the LATEST layout only — a user who
//      toggles three widgets in a row while offline should end up with one
//      write of the final state, not a replay of three stale intermediates.
//   3. If every retry fails, persists the layout to AsyncStorage as "dirty"
//      so it gets re-attempted on the next app start (see
//      flushDirtyRemoteLayout, called from useDashboardLayout's load()) or
//      the next persist() call, instead of being lost.

const DASHBOARD_LAYOUT_DIRTY_VERSION = 1;

function dirtyStorageKey(userId: string | null): string {
  return `dashboard_layout_dirty_v${DASHBOARD_LAYOUT_DIRTY_VERSION}:${userId ?? 'anon'}`;
}

interface DirtyRemoteLayout {
  layout: DashboardLayout;
  /** epoch ms — informational only; presence of the record is itself the guard. */
  updatedAt: number;
}

function isDirtyRemoteLayoutShape(v: unknown): v is { layout: unknown; updatedAt: unknown } {
  return typeof v === 'object' && v !== null && 'layout' in v && 'updatedAt' in v;
}

async function readDirtyRemoteLayout(userId: string | null): Promise<DirtyRemoteLayout | null> {
  try {
    const raw = await AsyncStorage.getItem(dirtyStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isDirtyRemoteLayoutShape(parsed) ||
      !isLayoutShape(parsed.layout) ||
      typeof parsed.updatedAt !== 'number'
    ) {
      return null;
    }
    return {
      layout: {
        order: resolveOrder(parsed.layout.order as DashboardWidgetId[]),
        hidden: sanitizeHidden(parsed.layout.hidden as DashboardWidgetId[]),
      },
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

async function writeDirtyRemoteLayout(
  userId: string | null,
  dirty: DirtyRemoteLayout,
): Promise<void> {
  try {
    await AsyncStorage.setItem(dirtyStorageKey(userId), JSON.stringify(dirty));
  } catch {
    // best-effort; worst case we just retry from scratch next persist() call
  }
}

async function clearDirtyRemoteLayout(userId: string | null): Promise<void> {
  try {
    await AsyncStorage.removeItem(dirtyStorageKey(userId));
  } catch {
    // best-effort
  }
}

/**
 * getDirtyRemoteLayout — true when a previous remote write for this user
 * failed after all retries and hasn't been confirmed synced since.
 *
 * Exported so the cross-device reconcile in useDashboardLayout's load() can
 * refuse to let a stale server copy clobber a local layout that is known to
 * be NEWER than the server (that's exactly what a dirty record means).
 */
export async function getDirtyRemoteLayout(userId: string | null): Promise<DashboardLayout | null> {
  const dirty = await readDirtyRemoteLayout(userId);
  return dirty ? dirty.layout : null;
}

/**
 * flushDirtyRemoteLayout — re-queues a previously-failed write.
 *
 * Call on app start (load()). If the process was killed before a retry could
 * run, the failure would otherwise sit in AsyncStorage forever. Fire-and-forget:
 * saveRemoteLayout does its own retry/backoff and re-marks dirty on failure.
 * Returns the dirty layout (or null) so the caller can also use its presence
 * as the "local is newer than remote" guard.
 */
export async function flushDirtyRemoteLayout(userId: string | null): Promise<DashboardLayout | null> {
  const dirty = await getDirtyRemoteLayout(userId);
  if (dirty) {
    saveRemoteLayout(userId, dirty).catch(() => {});
  }
  return dirty;
}

const REMOTE_WRITE_RETRY_DELAYS_MS = [1000, 5000];

// Latest requested layout per user, while a write (+ its retries) is in
// flight. A newer saveRemoteLayout call for the same user replaces the
// `layout` on the existing entry instead of starting a second loop — the
// in-flight loop re-reads this on every attempt, so it only ever ends up
// writing the LATEST layout, never a stale intermediate one.
const pendingRemoteWrites = new Map<string, { layout: DashboardLayout }>();

// console.warn fires at most once per process — this is background sync, not
// something to spam the console for every retry cycle.
let hasWarnedRemoteWriteFailure = false;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function writeRemoteLayoutOnce(userId: string, layout: DashboardLayout): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ dashboard_layout: { order: layout.order, hidden: layout.hidden } })
      .eq('id', userId);
    return !error;
  } catch {
    return false;
  }
}

async function runRemoteWriteLoop(userId: string): Promise<void> {
  let attempt = 0;
  for (;;) {
    const pending = pendingRemoteWrites.get(userId);
    if (!pending) return; // superseded to completion by another iteration
    const targetLayout = pending.layout;
    const ok = await writeRemoteLayoutOnce(userId, targetLayout);

    if (ok) {
      clearDirtyRemoteLayout(userId).catch(() => {});
      const current = pendingRemoteWrites.get(userId);
      if (current && current.layout === targetLayout) {
        // Nothing newer queued while this write was in flight — done.
        pendingRemoteWrites.delete(userId);
        return;
      }
      // A newer layout was queued mid-write (collapsed onto this same entry).
      // Loop again immediately for it, as a fresh write, not a retry.
      attempt = 0;
      continue;
    }

    if (attempt >= REMOTE_WRITE_RETRY_DELAYS_MS.length) {
      // Retries exhausted. Persist as dirty so this layout is re-attempted on
      // the next app start or the next persist() call, then stop — we never
      // want an unbounded background retry loop.
      await writeDirtyRemoteLayout(userId, { layout: targetLayout, updatedAt: Date.now() });
      pendingRemoteWrites.delete(userId);
      if (!hasWarnedRemoteWriteFailure) {
        hasWarnedRemoteWriteFailure = true;
        console.warn(
          '[dashboardLayout] remote layout sync failed after retries; will retry on next app start or edit',
        );
      }
      try {
        // Lazy require, not a static import: lib/analytics.ts pulls in
        // posthog-react-native (a native module) at module-load time, which
        // this file's pure-function tests deliberately avoid mocking. Only
        // touch it on the (rare) persistent-failure path.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Analytics } = require('./analytics') as typeof import('./analytics');
        Analytics.dashboardLayoutChanged({ action: 'remote_sync_failed' });
      } catch {
        // best-effort; analytics must never break layout persistence
      }
      return;
    }

    await sleep(REMOTE_WRITE_RETRY_DELAYS_MS[attempt]);
    attempt += 1;
  }
}

/**
 * saveRemoteLayout — persist to profiles.dashboard_layout (cross-device),
 * with bounded retry and a "dirty" fallback (see block comment above).
 *
 * No-op without a signed-in user. Never throws — a failure just means the
 * layout is queued as dirty until the next successful save.
 */
export async function saveRemoteLayout(
  userId: string | null,
  layout: DashboardLayout,
): Promise<void> {
  if (!userId) return;
  const existing = pendingRemoteWrites.get(userId);
  if (existing) {
    // A write (or its retries) is already in flight for this user — collapse
    // onto it. The running loop re-reads `layout` on every attempt.
    existing.layout = layout;
    return;
  }
  pendingRemoteWrites.set(userId, { layout });
  await runRemoteWriteLoop(userId);
}
