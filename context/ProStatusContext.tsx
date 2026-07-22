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

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSubscription } from '../hooks/useSubscription';
import { ProPaywallModal } from '../components/ProPaywallModal';
import { PAYWALL_BLOCKING_GRACE_MS } from '../lib/paywallTiming';
import {
  getProModalBlocking,
  setProModalBlocking,
  subscribeProModalBlocking,
} from '../lib/proModalBlocking';

interface ProStatusValue {
  viewerIsPro: boolean;
  /** Show the shared Stash Pro paywall. Optional featureKey is for analytics/context. */
  openPaywall: (featureKey?: string, onSubscribe?: () => void | Promise<void>) => void;
  /** Re-read entitlement from RevenueCat/Supabase. */
  refreshProStatus: () => void;
}

const ProStatusContext = createContext<ProStatusValue>({
  viewerIsPro: false,
  openPaywall: () => {},
  refreshProStatus: () => {},
});

type OpenPaywall = ProStatusValue['openPaywall'];

let globalOpenPaywall: OpenPaywall | null = null;

export function openGlobalPaywall(
  featureKey?: string,
  onSubscribe?: () => void | Promise<void>,
): boolean {
  if (!globalOpenPaywall) return false;
  globalOpenPaywall(featureKey, onSubscribe);
  return true;
}

/** True while the paywall is open/dismissing or its welcome modal is visible. */
export function useProModalBlocking(): boolean {
  return useSyncExternalStore(
    subscribeProModalBlocking,
    getProModalBlocking,
    getProModalBlocking,
  );
}

export function ProStatusProvider({ children }: { children: React.ReactNode }) {
  const { isPro, refresh } = useSubscription();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallTrigger, setPaywallTrigger] = useState<string | undefined>(undefined);
  const onSubscribeRef = useRef<(() => void | Promise<void>) | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openPaywall = useCallback<OpenPaywall>((featureKey, onSubscribe) => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    onSubscribeRef.current = onSubscribe ?? null;
    setProModalBlocking('paywall', true);
    setPaywallTrigger(featureKey);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallTrigger(undefined);
    onSubscribeRef.current = null;
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = setTimeout(() => {
      dismissTimerRef.current = null;
      setProModalBlocking('paywall', false);
    }, PAYWALL_BLOCKING_GRACE_MS);
    // Re-check entitlement on close so a fresh purchase updates badges/gates
    // immediately instead of waiting for the next app-foreground refresh.
    void refresh();
  }, [refresh]);

  const handleSubscribe = useCallback(async () => {
    await onSubscribeRef.current?.();
  }, []);

  useEffect(() => {
    globalOpenPaywall = openPaywall;
    return () => {
      if (globalOpenPaywall === openPaywall) globalOpenPaywall = null;
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
      onSubscribeRef.current = null;
      setProModalBlocking('paywall', false);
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
      <ProPaywallModal
        visible={paywallVisible}
        onClose={closePaywall}
        onSubscribe={handleSubscribe}
        trigger={paywallTrigger}
      />
    </ProStatusContext.Provider>
  );
}

export function useProStatus(): ProStatusValue {
  return useContext(ProStatusContext);
}
