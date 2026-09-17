// context/ProStatusContext.tsx
//
// App-level Pro state. Only Pro state — the paywall itself is mounted once at
// the app root by components/ProPaywallHost.tsx and driven by lib/paywallStore.ts.
//
//   const { viewerIsPro, openPaywall } = useProStatus();
//
// - viewerIsPro: is the signed-in viewer a Stash Pro subscriber? (computed once
//   here, not per row — see ProBadge.)
// - openPaywall(featureKey?): show the rich Stash Pro paywall. Every gate in the
//   app (ProGate, the Pro badge, locked "+ Add" doors, etc.) calls this, so the
//   upsell is consistent everywhere. It is a thin forward to presentPaywall().
//   A screen that needs purchase/close CALLBACKS uses hooks/usePaywall.ts
//   instead, which binds them to the screen's lifetime.
// - refreshProStatus(): re-read entitlement (e.g. after a purchase).

import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { useSubscription } from '../hooks/useSubscription';
import { presentPaywall } from '../lib/paywallStore';

interface ProStatusValue {
  viewerIsPro: boolean;
  /**
   * Entitlement hasn't been read yet. viewerIsPro is `false` during this window
   * — it's the initial state of useSubscription, not a verdict — so any gate
   * that PUNISHES a false (opening the paywall, withholding a Pro-only payload)
   * must check this first or it will punish real Pro members for tapping fast.
   * Gates that merely hide a Pro affordance can ignore it.
   */
  proStatusLoading: boolean;
  /** Show the shared Stash Pro paywall. Optional featureKey is for analytics/context. */
  openPaywall: (featureKey?: string) => void;
  /** Re-read entitlement from RevenueCat/Supabase. */
  refreshProStatus: () => void;
}

const ProStatusContext = createContext<ProStatusValue>({
  viewerIsPro: false,
  proStatusLoading: false,
  openPaywall: () => {},
  refreshProStatus: () => {},
});

/**
 * Open the shared paywall from outside React (push-tap handlers, module code).
 *
 * Returns void: it used to return false when no provider had registered itself
 * yet, which forced every caller into a retry-then-/upgrade ladder. The store is
 * module state, always there, so the request can no longer be dropped — the
 * root-mounted host picks it up on its next render (useSyncExternalStore, so
 * even one that lands before the host subscribes is not lost).
 */
export function openGlobalPaywall(featureKey?: string): void {
  presentPaywall({ trigger: featureKey });
}

export function ProStatusProvider({ children }: { children: React.ReactNode }) {
  const { isPro, loading: proStatusLoading, refresh } = useSubscription();

  const openPaywall = useCallback((featureKey?: string) => {
    presentPaywall({ trigger: featureKey });
  }, []);

  const refreshProStatus = useCallback(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<ProStatusValue>(
    () => ({ viewerIsPro: isPro, proStatusLoading, openPaywall, refreshProStatus }),
    [isPro, proStatusLoading, openPaywall, refreshProStatus],
  );

  return <ProStatusContext.Provider value={value}>{children}</ProStatusContext.Provider>;
}

export function useProStatus(): ProStatusValue {
  return useContext(ProStatusContext);
}
