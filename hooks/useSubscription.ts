import { useState, useEffect, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { getSubscriptionStatus } from '@/lib/subscription';

interface SubscriptionState {
  isPro: boolean;
  loading: boolean;
  expiresAt: Date | null;
  refresh: () => Promise<void>;
}

export function useSubscription(): SubscriptionState {
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    try {
      const status = await getSubscriptionStatus({ forceSync: true });
      setIsPro(status.isPro);
      setExpiresAt(status.expiresAt);
    } catch {
      setIsPro(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    // Re-check when app comes back to foreground
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') refresh();
    });

    return () => subscription.remove();
  }, [refresh]);

  return { isPro, loading, expiresAt, refresh };
}
