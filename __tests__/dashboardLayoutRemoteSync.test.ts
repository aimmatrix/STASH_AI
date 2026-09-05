/* eslint-disable import/first */
/**
 * __tests__/dashboardLayoutRemoteSync.test.ts
 *
 * Regression cover for "dashboard customize settings don't record": a failed
 * profiles.dashboard_layout write used to be dropped silently
 * (fire-and-forget `.catch(() => {})`), so a device that was offline (or hit
 * a flaky network) at edit time never got the layout to the server — another
 * device / a reinstall would never see it.
 *
 *   1. A failed remote write retries (bounded, with backoff) and can still
 *      land.
 *   2. If every retry fails, the layout is marked "dirty" in AsyncStorage,
 *      console.warn fires exactly once, and the analytics failure event
 *      fires — then the NEXT flush (app start / next persist) re-attempts
 *      and clears the dirty record once it lands.
 *   3. A NEWER local "dirty" layout is never clobbered by an OLDER remote
 *      copy in useDashboardLayout's cross-device reconcile (load()).
 */

// lib/dashboardLayout imports lib/supabase (cross-device sync) — stub it with
// a controllable update/select chain instead of the real client.
const mockUpdateResults: { error: unknown }[] = [];
const mockUpdateCalls: { order: unknown[]; hidden: unknown[] }[] = [];
const mockSelectResult: { data: unknown; error: unknown } = { data: null, error: null };

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (payload: { dashboard_layout: { order: unknown[]; hidden: unknown[] } }) => ({
        eq: () => {
          mockUpdateCalls.push({
            order: payload.dashboard_layout.order,
            hidden: payload.dashboard_layout.hidden,
          });
          const result = mockUpdateResults.shift() ?? { error: null };
          return Promise.resolve(result);
        },
      }),
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve(mockSelectResult),
        }),
      }),
    }),
  },
}));

// Both lib/dashboardLayout.ts (lazy require, persistent-failure path) and
// hooks/useDashboardLayout.ts (static import) pull in lib/analytics, whose
// posthog-react-native import crashes under jest — stub it.
const mockDashboardLayoutChanged = jest.fn();
jest.mock('../lib/analytics', () => ({
  Analytics: {
    dashboardLayoutChanged: (...args: unknown[]) => mockDashboardLayoutChanged(...args),
    dashboardLayoutModeApplied: jest.fn(),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';
import {
  flushDirtyRemoteLayout,
  getDirtyRemoteLayout,
  saveDashboardLayout,
  saveRemoteLayout,
} from '../lib/dashboardLayout';
import { DEFAULT_WIDGET_ORDER } from '../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../lib/dashboardWidgets';
import { useDashboardLayout } from '../hooks/useDashboardLayout';

const USER_ID = 'user-1';

function layoutA() {
  return {
    order: [...DEFAULT_WIDGET_ORDER] as DashboardWidgetId[],
    hidden: [] as DashboardWidgetId[],
  };
}

function layoutB() {
  return {
    order: [...DEFAULT_WIDGET_ORDER].reverse() as DashboardWidgetId[],
    hidden: ['categoryBudgets'] as DashboardWidgetId[],
  };
}

// Drives past the 1s + 5s backoff so a bounded retry chain settles.
const flushTimers = () => jest.advanceTimersByTimeAsync(10000);

beforeEach(async () => {
  mockUpdateResults.length = 0;
  mockUpdateCalls.length = 0;
  mockSelectResult.data = null;
  mockSelectResult.error = null;
  mockDashboardLayoutChanged.mockReset();
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a failed remote write retries and succeeds, without going dirty', async () => {
  jest.useFakeTimers();
  // First two attempts fail, the third (final) attempt succeeds.
  mockUpdateResults.push(
    { error: new Error('network blip') },
    { error: new Error('still down') },
    { error: null },
  );

  const promise = saveRemoteLayout(USER_ID, layoutA());
  await flushTimers();
  await promise;

  expect(mockUpdateCalls.length).toBe(3);
  expect(mockDashboardLayoutChanged).not.toHaveBeenCalled();
  await expect(getDirtyRemoteLayout(USER_ID)).resolves.toBeNull();
});

test('all retries failing marks the layout dirty, warns once, and a later flush clears it', async () => {
  jest.useFakeTimers();
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const layout = layoutA();

  // Every attempt (initial + 2 retries) fails.
  mockUpdateResults.push(
    { error: new Error('e1') },
    { error: new Error('e2') },
    { error: new Error('e3') },
  );

  const promise = saveRemoteLayout(USER_ID, layout);
  await flushTimers();
  await promise;

  expect(mockUpdateCalls.length).toBe(3);
  expect(warnSpy).toHaveBeenCalledTimes(1);
  expect(mockDashboardLayoutChanged).toHaveBeenCalledTimes(1);
  expect(mockDashboardLayoutChanged).toHaveBeenCalledWith({ action: 'remote_sync_failed' });

  await expect(getDirtyRemoteLayout(USER_ID)).resolves.toEqual(layout);

  // Next app start / next persist(): flushDirtyRemoteLayout re-queues the
  // dirty layout. This time the write lands, so the dirty record clears.
  mockUpdateResults.push({ error: null });
  const flushed = await flushDirtyRemoteLayout(USER_ID);
  expect(flushed).toEqual(layout);
  await flushTimers();

  expect(mockUpdateCalls.length).toBe(4);
  await expect(getDirtyRemoteLayout(USER_ID)).resolves.toBeNull();

  warnSpy.mockRestore();
});

test('load() never lets an older remote layout clobber a newer local dirty one', async () => {
  jest.useFakeTimers();
  const localLayout = layoutA();
  const staleRemoteLayout = layoutB();

  // Mirrors persist(): the local cache write always succeeds...
  await saveDashboardLayout(USER_ID, localLayout);
  // ...but the remote write for that same edit fails every retry, so it ends
  // up dirty — local is now NEWER than whatever is on the server.
  mockUpdateResults.push(
    { error: new Error('e1') },
    { error: new Error('e2') },
    { error: new Error('e3') },
  );
  const savePromise = saveRemoteLayout(USER_ID, localLayout);
  await flushTimers();
  await savePromise;
  await expect(getDirtyRemoteLayout(USER_ID)).resolves.toEqual(localLayout);

  // Simulate the next app start: real timers (the flush below succeeds on
  // its first attempt, no backoff needed), fresh call counters.
  jest.useRealTimers();
  mockDashboardLayoutChanged.mockClear();
  mockUpdateCalls.length = 0;

  // Server still has the OLDER layout — it never received this device's edit.
  mockSelectResult.data = {
    dashboard_layout: { order: staleRemoteLayout.order, hidden: staleRemoteLayout.hidden },
  };
  mockSelectResult.error = null;
  // The background re-flush that load() kicks off succeeds this time.
  mockUpdateResults.push({ error: null });

  const { result } = renderHook(() => useDashboardLayout(USER_ID, 'salary'));

  await waitFor(() => expect(result.current.loading).toBe(false));
  // Give the background reconcile + re-flush a chance to complete.
  await waitFor(() => expect(mockUpdateCalls.length).toBe(1));

  // The local (newer, previously-dirty) layout wins — NOT the stale remote copy.
  expect(result.current.order).toEqual(localLayout.order);
  expect([...result.current.hidden]).toEqual(localLayout.hidden);

  // And now that the flush landed, the dirty record is gone.
  await expect(getDirtyRemoteLayout(USER_ID)).resolves.toBeNull();
});
