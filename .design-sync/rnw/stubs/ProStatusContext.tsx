// Lightweight stub of context/ProStatusContext for the web bundle.
// The real one pulls in useSubscription → Supabase/RevenueCat (native).
// For static design-system previews we only need the hook to return safe
// no-op values so gated atoms (ProBadge) render their visible state.
import React, { createContext, useContext } from 'react';

const value = {
  viewerIsPro: false,
  openPaywall: (_featureKey?: string) => {},
  refreshProStatus: () => {},
};

const Ctx = createContext(value);

export function ProStatusProvider({ children }: { children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProStatus() {
  return useContext(Ctx);
}
