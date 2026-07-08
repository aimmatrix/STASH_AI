// context/ProStatusContext.tsx
//
// App-level Pro state + the single shared paywall.
//
//   const { viewerIsPro, openPaywall } = useProStatus();
//
// - viewerIsPro: is the signed-in viewer a Stash Pro subscriber? (computed once
//   here, not per row — see ProBadge.)
// - openPaywall(featureKey?): show the rich Stash Pro paywall. Every gate in the
//   app (ProGate, the Pro badge, locked "+ Add" doors, etc.) calls this, so the
//   upsell is consistent everywhere. A single <ProPaywallModal> is mounted here.
// - refreshProStatus(): re-read entitlement (e.g. after a purchase).

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSubscription } from '../hooks/useSubscription';
import { ProPaywallModal } from '../components/ProPaywallModal';

interface ProStatusValue {
  viewerIsPro: boolean;
  /** Show the shared Stash Pro paywall. Optional featureKey is for analytics/context. */
  openPaywall: (featureKey?: string) => void;
  /** Re-read entitlement from RevenueCat/Supabase. */
  refreshProStatus: () => void;
}

const ProStatusContext = createContext<ProStatusValue>({
  viewerIsPro: false,
  openPaywall: () => {},
  refreshProStatus: () => {},
});

let globalOpenPaywall: ((featureKey?: string) => void) | null = null;

export function openGlobalPaywall(featureKey?: string): boolean {
  if (!globalOpenPaywall) return false;
  globalOpenPaywall(featureKey);
  return true;
}

export function ProStatusProvider({ children }: { children: React.ReactNode }) {
  const { isPro, refresh } = useSubscription();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallTrigger, setPaywallTrigger] = useState<string | undefined>(undefined);

  const openPaywall = useCallback((featureKey?: string) => {
    setPaywallTrigger(featureKey);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallTrigger(undefined);
    // Re-check entitlement on close so a fresh purchase updates badges/gates
    // immediately instead of waiting for the next app-foreground refresh.
    void refresh();
  }, [refresh]);

  useEffect(() => {
    globalOpenPaywall = openPaywall;
    return () => {
      if (globalOpenPaywall === openPaywall) globalOpenPaywall = null;
    };
  }, [openPaywall]);

  const refreshProStatus = useCallback(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<ProStatusValue>(
    () => ({ viewerIsPro: isPro, openPaywall, refreshProStatus }),
    [isPro, openPaywall, refreshProStatus],
  );

  return (
    <ProStatusContext.Provider value={value}>
      {children}
      <ProPaywallModal visible={paywallVisible} onClose={closePaywall} trigger={paywallTrigger} />
    </ProStatusContext.Provider>
  );
}

export function useProStatus(): ProStatusValue {
  return useContext(ProStatusContext);
}
