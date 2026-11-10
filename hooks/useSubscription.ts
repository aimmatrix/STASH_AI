import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { getSubscriptionStatus } from '@/lib/subscription';
import { subscribeToSubscriptionChanges } from '@/lib/subscriptionEvents';

interface SubscriptionState {
  isPro: boolean;
  loading: boolean;
  expiresAt: Date | null;
  /**
   * The user id whose entitlement was read successfully (RevenueCat, profile or
   * the offline cache; not an error and not "unavailable"). null until then, and
   * again the moment the signed-in user changes. For layout hints that must only
   * be stored from a real read that belongs to the current user.
   */
  readOkUserId: string | null;
  refresh: () => Promise<void>;
}

interface Resolved {
  /** The user this value belongs to. */
  userId: string | null;
  isPro: boolean;
  loading: boolean;
  expiresAt: Date | null;
  ok: boolean;
}

export function useSubscription(userId: string | null = null): SubscriptionState {
  const [read, setRead] = useState<Resolved>({ userId, isPro: false, loading: true, expiresAt: null, ok: false });
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const refresh = useCallback(async () => {
    const forUser = userId;
    // A read that lands after the signed-in user changed belongs to nobody now.
    const stale = () => userIdRef.current !== forUser;
    try {
      const status = await getSubscriptionStatus({ forceSync: true });
      if (stale()) return;
      setRead({
        userId: forUser,
        isPro: status.isPro,
        loading: false,
        expiresAt: status.expiresAt,
        ok: status.source !== 'unavailable',
      });
    } catch {
      if (stale()) return;
      setRead((prev) => ({
        userId: forUser,
        isPro: false,
        loading: false,
        expiresAt: prev.userId === forUser ? prev.expiresAt : null,
        ok: false,
      }));
    }
  }, [userId]);

  useEffect(() => {
    refresh();

    // Re-check when app comes back to foreground
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') refresh();
    });

    // Re-read entitlement when anything fires notifySubscriptionsChanged() —
    // notably a referral redemption (lib/referral.ts) or a fresh purchase. This
    // is what makes a server-granted Pro window flip viewerIsPro (and every Pro
    // gate/badge) live, in-session, without waiting for a background→foreground
    // cycle or app restart.
    const unsubscribe = subscribeToSubscriptionChanges(() => { void refresh(); });

    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, [refresh]);

  // A value read for another user is not this user's: until this user's own read
  // lands, report the initial "not read yet" state instead of the previous user's.
  const owned = read.userId === userId;
  return {
    isPro: owned ? read.isPro : false,
    loading: owned ? read.loading : true,
    expiresAt: owned ? read.expiresAt : null,
    readOkUserId: owned && read.ok ? userId : null,
    refresh,
  };
}
