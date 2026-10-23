// context/ProStatusContext.tsx
//
// App-level Pro state + the single shared paywall.
//
//   const { viewerIsPro, openPaywall } = useProStatus();
//
// - viewerIsPro: is the signed-in viewer a Stash Pro subscriber? (computed once
//   here, not per row — see ProBadge.)
// - openPaywall(trigger): show the rich Stash Pro paywall. Every gate in the
//   app (ProGate, the Pro badge, locked "+ Add" doors, etc.) calls this, so the
//   upsell is consistent everywhere. A single <ProPaywallModal> is mounted here.
// - refreshProStatus(): re-read entitlement (e.g. after a purchase).

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSubscription } from '../hooks/useSubscription';
import { ProPaywallModal } from '../components/ProPaywallModal';
import { paywallTriggerOrUnspecified, UNSPECIFIED_PAYWALL_TRIGGER, type PaywallTrigger } from '../lib/paywallTrigger';
import { openAccessFor, paywallRedirectsToAccess } from '../lib/access/accessGateRegistry';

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
  /** Show the shared Stash Pro paywall. `trigger` (the feature or door that surfaced it) is required: it is the paywall funnel's only "where". */
  openPaywall: (trigger: PaywallTrigger) => void;
  /** Re-read entitlement from RevenueCat/Supabase. */
  refreshProStatus: () => void;
}

const ProStatusContext = createContext<ProStatusValue>({
  viewerIsPro: false,
  proStatusLoading: false,
  openPaywall: () => {},
  refreshProStatus: () => {},
});

let globalOpenPaywall: ((trigger: PaywallTrigger) => void) | null = null;


export function openGlobalPaywall(trigger: PaywallTrigger): boolean {
  if (!globalOpenPaywall) return false;
  globalOpenPaywall(trigger);
  return true;
}

export function ProStatusProvider({ children }: { children: React.ReactNode }) {
  const { isPro, loading: proStatusLoading, refresh } = useSubscription();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallTrigger, setPaywallTrigger] = useState<PaywallTrigger>(UNSPECIFIED_PAYWALL_TRIGGER);

  const openPaywall = useCallback((trigger: PaywallTrigger) => {
    // Seven-day access pilot: a member's Pro doors lead to the cohort's own
    // start/subscribe screens, never the legacy multi-plan paywall (E04).
    if (paywallRedirectsToAccess()) {
      openAccessFor(paywallTriggerOrUnspecified(trigger));
      return;
    }
    setPaywallTrigger(paywallTriggerOrUnspecified(trigger));
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallTrigger(UNSPECIFIED_PAYWALL_TRIGGER);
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
    () => ({ viewerIsPro: isPro, proStatusLoading, openPaywall, refreshProStatus }),
    [isPro, proStatusLoading, openPaywall, refreshProStatus],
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
