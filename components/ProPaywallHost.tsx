// components/ProPaywallHost.tsx
//
// The ONE mount of <ProPaywallModal>, at the app root (app/_layout.tsx). Named
// after components/pro/ProWelcomeHost.tsx, which solved the same problem: a
// surface that can fire from any route must not live on any one route.
//
// It replaces 15 screen-local mounts, each with its own `paywallVisible`
// useState. Screens now call usePaywall().presentPaywall(...); module code calls
// openGlobalPaywall(). See lib/paywallStore.ts for why root-mounting is a
// correctness requirement (opaque full-screen takeover, window-space insets)
// rather than tidiness.

import React, { useEffect, useRef, useSyncExternalStore } from 'react';

import { ProPaywallModal } from './ProPaywallModal';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import {
    dismissPaywall,
    getActivePaywall,
    isPaywallActive,
    subscribePaywall,
} from '../lib/paywallStore';
import { ensureStashProSync } from '../lib/subscription';

export function ProPaywallHost() {
    const { refreshProStatus } = useProStatus();
    const { user } = useAuth();
    const active = useSyncExternalStore(subscribePaywall, getActivePaywall, getActivePaywall);

    // Sign-out / account switch must never leave a purchase surface up for the
    // next user on this device. An ownerless presentation (openGlobalPaywall
    // from a push tap) has no screen whose unmount would clear it, so the host
    // has to. Mirrors how clearGoalInvitesCache() is wired off `user?.id`.
    const userId = user?.id ?? null;
    const firstUserRef = useRef(true);
    useEffect(() => {
        if (firstUserRef.current) {
            firstUserRef.current = false;
            return;
        }
        dismissPaywall();
    }, [userId]);

    if (!active) return null;

    return (
        <ProPaywallModal
            // Not cosmetic. ProPaywallModal carries per-open refs (viewedRef,
            // offeringLoadRef, armRef) plus selectedPkg/isPurchasing state.
            // Screen-local mounts gave a fresh instance per presentation; at the
            // root, without a key, a second present would reuse the instance and
            // viewedRef would swallow the second paywall_viewed — corrupting the
            // A/B arm data the paywall was just fixed to report.
            key={active.id}
            visible
            trigger={active.trigger}
            // Derived, not passed by callers: every 'value_moment' presentation
            // wanted the warm copy and nothing else ever did.
            variant={active.trigger === 'value_moment' ? 'warm' : 'default'}
            onSubscribe={async () => {
                // FIX (BUG-26-6): this await has to complete before the screen
                // reads entitlement, or the UI flips back to "free" for a beat
                // after a real purchase. Owned here so no screen has to
                // remember it — it used to be hand-copied into three call sites
                // and one of them got the await wrong.
                try {
                    await ensureStashProSync();
                } catch {
                    /* entitlement still lands via the RevenueCat listener */
                }
                await active.onSubscribe?.();
            }}
            onClose={() => {
                // A stale modal must not close a newer paywall: the solon-call
                // gate presents the value-moment paywall from inside its own
                // onSubscribe, and the gate's onClose() arrives afterwards.
                if (!isPaywallActive(active.id)) return;
                // Dismiss FIRST, then the side effect — today's order at every
                // navigating call site (app/manual-bank/new.tsx did
                // `setPaywallVisible(false); router.back()`).
                dismissPaywall(active.id);
                active.onClose?.();
                // Was ProStatusProvider.closePaywall's `void refresh()`: re-read
                // entitlement once per open so badges/gates update immediately
                // instead of waiting for the next foreground.
                refreshProStatus();
            }}
        />
    );
}

export default ProPaywallHost;
