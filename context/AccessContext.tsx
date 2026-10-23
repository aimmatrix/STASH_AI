// context/AccessContext.tsx
//
// The seven-day access pilot, app-wide (docs/implementation/stash-experience).
//
//   const { phase, grant, requireAccess } = useAccess();
//
// - phase: what the server says about this account (lib/access/accessPolicy),
//   with loading/unknown kept apart from expired.
// - requireAccess(kind, trigger): call before NEW work. Returns true when the
//   work may go ahead; otherwise opens the one right surface (start the free
//   week, or subscribe) and returns false. Drafts stay with the caller.
// - Inert unless the bundle flag accessPilot is on: every account then reads
//   'not_in_pilot' and nothing here touches the network.
//
// Also owns the per-account housekeeping: cache + lease + reminders are
// cleared when the signed-in account changes (A16, N10), the offline lease is
// refreshed while entitled, and reminders follow the grant (N05, N07).

import { router, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessContext, type AccessValue, type AccessWorkKind } from './accessValue';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { isAccessPilotEnabled } from '../lib/featureFlags';
import { getSubscriptionStatus, syncServerEntitlementNow } from '../lib/subscription';
import { notifySubscriptionsChanged, subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import {
    ACCESS_GRANT_MS,
    capabilitiesFor,
    estimateServerNow,
    isPilotPhase,
    refusalAction,
    resolveAccessPhase,
    type AccessPhase,
    type AccessServerState,
} from '../lib/access/accessPolicy';
import {
    clearAccessCaches,
    fetchAccessState,
    monoNow,
    prepareAccessOffer,
    readCachedAccess,
    refreshOfflineLease,
    requestScanAdmission,
    startAccessPeriod,
    type StartResult,
    type StorefrontHint,
} from '../lib/access/accessClient';
import { loadStorefrontHint } from '../lib/access/storefront';
import { cancelAccessReminders, scheduleAccessReminders } from '../lib/access/accessNotifications';
import { emitAccessEvent } from '../lib/access/accessEvents';
import { clearAccessMilestones } from '../lib/access/accessMilestones';
import { setAccessGateRegistry } from '../lib/access/accessGateRegistry';
import { devFixturePhase, fixtureState, setDevFixture, subscribeDevFixture, type FixturePhase } from '../lib/access/devFixture';
import { countAccessBlocked, flushQueueSafe } from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';
import { setWidgetAccessUnavailable } from '../lib/widgetSnapshot';

function navigate(path: string): void {
    try {
        router.push(path as Href);
    } catch {
        // Navigation not ready (cold start): the banner still offers the same door.
    }
}

export function AccessProvider({ children }: { children: React.ReactNode }) {
    const enabled = isAccessPilotEnabled();
    const { user } = useAuth();
    // A __DEV__ fixture review needs no account (lib/access/devFixture): the
    // synthetic state never reaches the server, so a placeholder id is safe.
    const fixtureAtMount = devFixturePhase();
    const userId = user && !user.is_anonymous ? user.id : (enabled && fixtureAtMount ? 'dev-fixture' : null);

    const [state, setState] = useState<AccessServerState | null>(null);
    const [fetchedAtMono, setFetchedAtMono] = useState(0);
    const [fromCache, setFromCache] = useState(false);
    const [loading, setLoading] = useState(true);
    const [storePro, setStorePro] = useState(false);
    const [storefront, setStorefront] = useState<StorefrontHint>({ storefront: null, currency: null });
    const [tick, setTick] = useState(0);
    const lastUserRef = useRef<string | null>(null);
    // __DEV__-only synthetic states for visual review (lib/access/devFixture).
    const [fixture, setFixture] = useState<FixturePhase | null>(devFixturePhase());
    useEffect(() => subscribeDevFixture(() => setFixture(devFixturePhase())), []);
    const isFixture = enabled && fixture !== null;
    const inflight = useRef<Promise<void> | null>(null);
    const storefrontRef = useRef(storefront);
    storefrontRef.current = storefront;

    const apply = useCallback((next: AccessServerState, mono: number, cached: boolean) => {
        setState(next);
        setFetchedAtMono(mono);
        setFromCache(cached);
    }, []);

    const refresh = useCallback(async () => {
        if (!enabled || !userId || isFixture) return;
        if (inflight.current) return inflight.current;
        const task = (async () => {
            try {
                const [hint, sub] = await Promise.all([
                    loadStorefrontHint().catch(() => storefrontRef.current),
                    getSubscriptionStatus().catch(() => null),
                ]);
                setStorefront(hint);
                setStorePro(!!sub?.isPro && sub.source === 'revenuecat');
                const res = await fetchAccessState(userId, hint);
                if (res.ok) {
                    apply(res.state, res.fetchedAtMono, res.fromCache);
                    if (!res.fromCache && res.state.member && res.state.entitled && res.state.grant) {
                        void refreshOfflineLease(userId);
                    }
                } else if (res.reason === 'not_deployed') {
                    // Backend not migrated here: legacy rules, no pilot surfaces.
                    setState(null);
                }
            } finally {
                setLoading(false);
            }
        })();
        inflight.current = task;
        try { await task; } finally { inflight.current = null; }
    }, [enabled, userId, apply, isFixture]);

    // Account changes: forget the previous account's access entirely.
    useEffect(() => {
        if (!enabled) return;
        const previous = lastUserRef.current;
        if (previous && previous !== userId) {
            void clearAccessCaches(previous);
            void clearAccessMilestones(previous);
            void cancelAccessReminders();
        }
        lastUserRef.current = userId;
        setState(null);
        setFromCache(false);
        setStorePro(false);
        setLoading(true);
        if (!userId) {
            setLoading(false);
            return;
        }
        if (isFixture && fixture) {
            apply(fixtureState(fixture, Date.now()), monoNow(), false);
            setLoading(false);
            return;
        }
        let cancelled = false;
        void readCachedAccess(userId).then(cached => {
            if (!cancelled && cached) apply(cached.state, monoNow(), true);
        });
        void refresh();
        return () => { cancelled = true; };
    }, [enabled, userId, refresh, apply, isFixture, fixture]);

    // Foreground, purchases and redemptions re-read the server.
    useEffect(() => {
        if (!enabled) return;
        const sub = AppState.addEventListener('change', s => { if (s === 'active') void refresh(); });
        const unsub = subscribeToSubscriptionChanges(() => { void refresh(); });
        return () => { sub.remove(); unsub(); };
    }, [enabled, refresh]);

    // Phase boundaries (ending soon, expired) are crossed while the app is open.
    useEffect(() => {
        if (!enabled || !state?.grant) return;
        const id = setInterval(() => setTick(t => t + 1), 60_000);
        return () => clearInterval(id);
    }, [enabled, state?.grant]);

    const serverNow = useCallback(
        () => (state ? estimateServerNow(state, fetchedAtMono, monoNow()) : Date.now()),
        [state, fetchedAtMono],
    );

    const phase: AccessPhase = useMemo(() => {
        if (!enabled) return 'not_in_pilot';
        if (!userId) return 'not_in_pilot';
        return resolveAccessPhase({ state, now: serverNow(), storePro: isFixture ? false : storePro, loading });
        // tick re-evaluates the clock-driven phases
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, userId, state, storePro, loading, serverNow, tick, isFixture]);

    // The week ends while the app is open: Pro status must follow at once, not on
    // the next foreground (otherwise Pro screens stay unlocked while the server
    // refuses). Fires once per transition into 'expired'.
    const prevPhase = useRef<AccessPhase>(phase);
    useEffect(() => {
        const was = prevPhase.current;
        prevPhase.current = phase;
        if (phase === 'expired' && (was === 'active' || was === 'ending_soon')) notifySubscriptionsChanged();
    }, [phase]);

    // Reminders follow the grant; a purchase or any other access cancels them.
    useEffect(() => {
        if (!enabled || !state || fromCache || isFixture) return;
        if ((phase === 'active' || phase === 'ending_soon') && state.grant) {
            void scheduleAccessReminders(state.grant, serverNow()).then(outcome =>
                emitAccessEvent('access_reminder_schedule', { outcome, phase }));
        } else if (phase === 'subscribed' || phase === 'not_in_pilot') {
            void cancelAccessReminders();
        }
    }, [enabled, state, fromCache, phase, serverNow, isFixture]);

    const prepareOffer = useCallback(async () => {
        if (!enabled || !userId) return null;
        if (isFixture && fixture) {
            const next = fixture === 'eligible' ? 'not_started' : fixture;
            if (next !== fixture) setDevFixture({ phase: next });
            const st = fixtureState(next, Date.now());
            apply(st, monoNow(), false);
            return st;
        }
        const hint = await loadStorefrontHint().catch(() => storefrontRef.current);
        setStorefront(hint);
        const res = await prepareAccessOffer(userId, hint);
        if (res.ok) {
            apply(res.state, res.fetchedAtMono, res.fromCache);
            return res.state;
        }
        return null;
    }, [enabled, userId, apply, isFixture, fixture]);

    const start = useCallback(async (): Promise<StartResult> => {
        if (!enabled || !userId) return { ok: false, status: 'error', state: null };
        if (isFixture) {
            setDevFixture({ phase: 'active' });
            const st = { ...fixtureState('active', Date.now()) };
            st.grant = { id: 'fixture-grant', startedAt: Date.now(), endsAt: Date.now() + ACCESS_GRANT_MS };
            const mono = monoNow();
            apply(st, mono, false);
            return { ok: true, status: 'started', state: st, fetchedAtMono: mono };
        }
        const res = await startAccessPeriod(userId);
        if (res.ok) {
            apply(res.state, res.fetchedAtMono, false);
            void refreshOfflineLease(userId);
            // Pro status (useSubscription / ProStatusContext) re-reads the
            // profile now, so Pro doors open at once instead of on next foreground.
            notifySubscriptionsChanged();
        } else if (res.state) {
            apply(res.state, monoNow(), false);
        }
        return res;
    }, [enabled, userId, apply, isFixture]);

    const openStart = useCallback((source: string) => {
        navigate(`/access/start?source=${encodeURIComponent(source)}`);
    }, []);
    const openSubscribe = useCallback((source: string) => {
        navigate(`/access?source=${encodeURIComponent(source)}`);
    }, []);

    // The server's enforcement switch decides whether an ended / unstarted week
    // blocks anything; unknown state keeps the conservative default.
    const serverEnforces = state ? state.enforcementEnabled : true;
    const capabilities = useMemo(() => capabilitiesFor(phase, serverEnforces), [phase, serverEnforces]);

    const requireAccess = useCallback((kind: AccessWorkKind, trigger: string): boolean => {
        const door = capabilities[kind];
        if (door === 'allow') return true;
        emitAccessEvent('access_gate_shown', { kind, phase, door, trigger });
        if (door === 'start') openStart(trigger);
        else if (door === 'subscribe') openSubscribe(trigger);
        // 'wait': access is still being read; the caller keeps its draft and
        // shows its own "checking" state. Kick a refresh.
        else void refresh();
        return false;
    }, [capabilities, phase, openStart, openSubscribe, refresh]);

    const scanAdmission = useCallback(async (): Promise<string | null> => {
        if (!enabled || !userId || isFixture) return null;
        return requestScanAdmission();
    }, [enabled, userId, isFixture]);

    const handleServerRefusal = useCallback((trigger: string) => {
        const action = refusalAction(phase);
        emitAccessEvent('access_gate_shown', { kind: 'coreWrite', phase, door: action === 'reconcile' ? 'wait' : action, trigger });
        if (action === 'start') { openStart(trigger); return; }
        if (action === 'subscribe') { openSubscribe(trigger); return; }
        void (async () => {
            const synced = await syncServerEntitlementNow();
            await refresh();
            if (synced) await flushQueueSafe(supabase, undefined, { retryAccessBlocked: true, ignoreBackoff: true, trigger: 'unknown' });
        })();
    }, [phase, openStart, openSubscribe, refresh]);

    // The home-screen widget must not keep showing a figure that can no longer
    // be kept current (expired / not started): it shows "Open Stash" instead.
    useEffect(() => {
        const frozen = enabled && !isFixture && !!userId && (phase === 'expired' || phase === 'not_started');
        setWidgetAccessUnavailable(frozen ? userId : null);
    }, [enabled, isFixture, userId, phase]);

    // Rows kept on the phone while access was missing go up once it is back.
    const entitledPhase = phase === 'active' || phase === 'ending_soon' || phase === 'subscribed';
    useEffect(() => {
        if (!enabled || !userId || !entitledPhase || fromCache || isFixture) return;
        void countAccessBlocked(userId).then(n => {
            if (n > 0) void flushQueueSafe(supabase, undefined, { retryAccessBlocked: true, ignoreBackoff: true, trigger: 'unknown' });
        });
    }, [enabled, userId, entitledPhase, fromCache, isFixture]);

    // Pilot members never see the legacy multi-plan paywall: every Pro door
    // leads to the one monthly membership with the cohort's terms (E04). Plain
    // modules (lib/subscription helpers, ProPaywallModal) read the same
    // decisions through lib/access/accessGateRegistry.
    useEffect(() => {
        if (!enabled) return;
        setAccessGateRegistry({
            door: kind => capabilities[kind],
            redirectsPaywall: () => isPilotPhase(phase) && phase !== 'eligible',
            openFor: trigger => {
                if (phase === 'not_started') openStart(trigger);
                else openSubscribe(trigger);
            },
        });
        return () => setAccessGateRegistry(null);
    }, [enabled, phase, capabilities, openStart, openSubscribe]);

    const value = useMemo<AccessValue>(() => ({
        enabled,
        phase,
        state,
        grant: state?.grant ?? null,
        capabilities,
        fromCache,
        serverNow,
        storefront,
        refresh,
        prepareOffer,
        start,
        requireAccess,
        openStart,
        openSubscribe,
        handleServerRefusal,
        requestScanAdmission: scanAdmission,
    }), [enabled, phase, state, capabilities, fromCache, serverNow, storefront, refresh, prepareOffer, start, requireAccess, openStart, openSubscribe, handleServerRefusal, scanAdmission]);

    return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export { useAccess } from './accessValue';
