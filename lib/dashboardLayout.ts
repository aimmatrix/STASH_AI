// lib/dashboardLayout.ts
// Persistence and ordering logic for the customisable dashboard layout.
// Pure functions (resolveOrder, sanitizeHidden, defaultLayout) are kept side-effect-free
// so they can be unit-tested without mocking AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { DASHBOARD_WIDGETS, DEFAULT_WIDGET_ORDER } from './dashboardWidgets';
import type { DashboardWidgetId } from './dashboardWidgets';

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

/** The set of all currently registered widget ids. */
const REGISTRY_IDS = new Set<DashboardWidgetId>(DEFAULT_WIDGET_ORDER);

/**
 * resolveOrder — pure, no side effects.
 *
 * Returns a full, valid ordered list of every known widget id:
 * 1. Start from savedOrder.
 * 2. DROP ids that are no longer in the registry (stale / removed widgets).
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
    if (REGISTRY_IDS.has(id) && !seen.has(id)) {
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
 */
export function defaultLayout(): DashboardLayout {
  return {
    order: [...DEFAULT_WIDGET_ORDER],
    hidden: DASHBOARD_WIDGETS.filter((w) => w.defaultHidden === true).map((w) => w.id),
  };
}

/**
 * loadDashboardLayout — async, reads from AsyncStorage.
 *
 * Returns defaultLayout() if no saved layout is found or if the stored JSON is corrupt.
 * Always calls resolveOrder + sanitizeHidden so the layout is valid even after a widget
 * registry change (e.g. new widget added in a future app version).
 */
export async function loadDashboardLayout(userId: string | null): Promise<DashboardLayout> {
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

    if (!raw) return defaultLayout();

    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Array.isArray((parsed as { order?: unknown }).order) ||
      !Array.isArray((parsed as { hidden?: unknown }).hidden)
    ) {
      return defaultLayout();
    }

    const candidate = parsed as { order: unknown[]; hidden: unknown[] };
    const order = resolveOrder(candidate.order as DashboardWidgetId[]);
    const hidden = sanitizeHidden(candidate.hidden as DashboardWidgetId[]);
    return { order, hidden };
  } catch {
    return defaultLayout();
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

/**
 * saveRemoteLayout — best-effort persist to profiles.dashboard_layout (cross-device).
 *
 * No-op without a signed-in user. Never throws — a failed sync just means the layout
 * stays on this device until the next successful save.
 */
export async function saveRemoteLayout(
  userId: string | null,
  layout: DashboardLayout,
): Promise<void> {
  if (!userId) return;
  try {
    await supabase
      .from('profiles')
      .update({ dashboard_layout: { order: layout.order, hidden: layout.hidden } })
      .eq('id', userId);
  } catch {
    // best-effort; AsyncStorage remains the offline source of truth
  }
}

// ── One-time default-layout reset (2026-07-22) ──────────────────────────────
// The default VISIBLE set changed (aiWhisper, categoryBudgets, netWorth,
// firstWins). Existing users with a saved layout get reset to the new
// default EXACTLY ONCE on the release that ships this change; brand-new
// users just get the new default with no "reset" messaging (there was
// nothing to reset).

function defaultResetFlagKey(userId: string | null): string {
  return `dashboard_default_reset_2026_07:${userId ?? 'anon'}`;
}

export type DefaultResetOutcome = 'reset' | 'fresh' | 'done';

/**
 * applyOneTimeDefaultReset — runs before the normal load/reconcile.
 *
 * - If the flag is already set → 'done' (already handled, no-op).
 * - Else, check whether ANY pre-existing saved layout exists (local v2 key,
 *   local legacy v1 key, or a non-null remote profiles.dashboard_layout).
 *   - None exists → this is a brand-new user. Set the flag and return
 *     'fresh' — no reset actually happened, so the caller must not show
 *     "your dashboard got a refresh" messaging.
 *   - One exists → overwrite the local cache with defaultLayout(), best-effort
 *     mirror to remote, set the flag, and return 'reset'.
 *
 * Guard against double-run: the flag is set before returning in every branch,
 * so a remounted hook (or a second concurrent caller) that races this call
 * will see the flag on its next check. If the remote write in the 'reset'
 * branch fails, the local flag still prevents re-running on this device —
 * accepted edge case: a second device that hasn't seen the flag could still
 * pull the stale pre-reset remote layout once before this device's next
 * successful remote write catches up.
 */
export async function applyOneTimeDefaultReset(
  userId: string | null,
): Promise<DefaultResetOutcome> {
  const flagKey = defaultResetFlagKey(userId);
  try {
    const flag = await AsyncStorage.getItem(flagKey);
    if (flag === '1') return 'done';

    // Check for ANY pre-existing saved layout — local (v2 or legacy v1) or remote.
    const [localV2, localV1] = await Promise.all([
      AsyncStorage.getItem(storageKey(userId)),
      AsyncStorage.getItem(legacyV1StorageKey(userId)),
    ]);
    let hasRemote = false;
    let remoteUnknown = false;
    if (userId) {
      const remote = await fetchRemoteLayout(userId);
      if (remote.status === 'ok') {
        hasRemote = remote.layout !== null;
      } else {
        remoteUnknown = true;
      }
    }

    const hasExistingLayout = Boolean(localV2) || Boolean(localV1) || hasRemote;

    if (!hasExistingLayout) {
      // If we couldn't reach the remote we can't tell "brand-new user" from
      // "fresh install of an existing account" — leave the flag unset and
      // retry on the next launch instead of silently skipping their reset.
      if (remoteUnknown) return 'done';
      await AsyncStorage.setItem(flagKey, '1').catch(() => {});
      return 'fresh';
    }

    const def = defaultLayout();
    await saveDashboardLayout(userId, def).catch(() => {});
    await saveRemoteLayout(userId, def).catch(() => {});
    await AsyncStorage.setItem(flagKey, '1').catch(() => {});
    return 'reset';
  } catch {
    // Fail safe: treat an unexpected error as 'done' so we never loop or
    // repeatedly attempt a reset — the user just keeps whatever layout they
    // already have (local cache / previous defaults).
    return 'done';
  }
}
