// hooks/usePaywall.ts
//
// The screen-side half of the single root-mounted paywall (lib/paywallStore.ts
// + components/ProPaywallHost.tsx). This is the only paywall module a screen
// should import; non-React callers (module code, push-tap handlers) use
// `openGlobalPaywall` / the store directly.
//
// ── The problem this hook exists to solve ──────────────────────────────────
//
// Before the root mount, every screen rendered its OWN <ProPaywallModal>, so a
// paywall unmounted WITH the screen that raised it and its callbacks — which
// capture that screen's state setters, refs and fetchers — could never fire
// against a dead component. Hoisting the modal to the app root decouples those
// lifetimes, so the two guarantees have to be restored explicitly:
//
//  1. CALLBACKS NEVER RUN AGAINST A DEAD SCREEN. Every closure is wrapped in a
//     mountedRef check at present() time. This is needed INDEPENDENTLY of (2):
//     ProPaywallModal's handlePurchase is a plain async closure that will
//     `await onSubscribe?.()` whenever RevenueCat returns, host mounted or not.
//     Unwrapped, app/assistant/[id].tsx's runCheckinAdvice() — a network call
//     plus navigation — would fire for a screen that is gone.
//
//  2. A PAYWALL DOES NOT OUTLIVE ITS PRESENTER. Unmount cleanup calls
//     dismissPaywall(id), ownership-checked, so it is a no-op if the user
//     already closed it or another screen has since presented. It never runs
//     onClose, which is exactly today's behaviour on screen teardown.
//
// Deliberately NO busy/in-flight flag, watchdog or onPurchasingChange prop.
// Tearing down mid-purchase is safe and verified: purchasePackage still
// resolves; Analytics.subscriptionStarted and scheduleTrialEndingReminder still
// fire (they live inside handleSubscribe's closure, not React state);
// `await onSubscribe?.()` hits the guard and no-ops; onClose() reaches the host,
// which bails because isPaywallActive(id) is false; and the deferred
// emitProWelcome still lands on the root-mounted ProWelcomeHost (which also has
// consumeUnseenProWelcome for a no-host landing). The paying user keeps their
// entitlement and gets the celebration. Only the dead screen's state mutations
// are dropped — which is the point.
//
// ── Call this at SCREEN level ──────────────────────────────────────────────
//
// A component with a shorter life than the screen (a list row, a conditionally
// rendered card) would kill the paywall the moment it re-renders away, because
// its unmount cleanup dismisses. Hoist the hook to the screen component and
// pass `presentPaywall` down.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import {
    dismissPaywall,
    getActivePaywall,
    presentPaywall as presentPaywallInStore,
    subscribePaywall,
    type PaywallRequest,
} from '../lib/paywallStore';

export interface UsePaywall {
    /** Present the shared paywall, bound to this component's lifetime. Fire-and-forget. */
    presentPaywall: (request?: PaywallRequest) => void;
    /**
     * Is a paywall THIS component presented currently up? Owner-scoped on
     * purpose — it replaces a screen-local `paywallVisible` useState, so it must
     * not go true for a paywall some unrelated screen raised.
     */
    paywallVisible: boolean;
}

export function usePaywall(): UsePaywall {
    const mountedRef = useRef(true);
    const idRef = useRef<number | null>(null);
    const [ownedId, setOwnedId] = useState<number | null>(null);
    const active = useSyncExternalStore(subscribePaywall, getActivePaywall, getActivePaywall);

    useEffect(() => {
        // Re-arm on mount as well as clearing on unmount: StrictMode/Fast
        // Refresh double-invoke the effect, and a ref left false would silently
        // neutralise every callback for the rest of the screen's life.
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (idRef.current !== null) dismissPaywall(idRef.current);
        };
    }, []);

    const present = useCallback((request: PaywallRequest = {}) => {
        const { trigger, onSubscribe, onClose } = request;
        const id = presentPaywallInStore({
            trigger,
            onSubscribe: onSubscribe
                ? () => {
                    if (!mountedRef.current) return;
                    return onSubscribe();
                }
                : undefined,
            onClose: onClose
                ? () => {
                    if (!mountedRef.current) return;
                    onClose();
                }
                : undefined,
        });
        idRef.current = id;
        setOwnedId(id);
    }, []);

    const paywallVisible = active !== null && ownedId !== null && active.id === ownedId;

    return { presentPaywall: present, paywallVisible };
}

export default usePaywall;
