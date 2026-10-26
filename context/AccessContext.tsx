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
//
// "Not decided yet" is not "no" (P2, GAP P-G04 / O-G06): an empty store hint,
// storefront_unknown, profile_pending, verification_required or a failed read
// is asked again after 3 s, 10 s and 30 s, and on reconnect; the last good
// hint is reused and such an answer is never cached. While that runs,
// startPending is true so Home holds every upsell, and the phase stays on
// legacy rules (nothing is blocked while we wait). A Pro door opened in that
// window waits (at most 4 s) for the answer instead of showing the priced
// paywall to someone who is about to be offered free Pro (F15).
//
// The free weekly allowance (D26): `requireAccess('manualExpense', …)` is the one door that lets an expired member
// add a manual expense, while the server's `expired_allowance` says they have free ones left this week.
// ONE derived view (accessPolicy.derivedAllowance) feeds the gate, the quiet line and the toast's count: the server's
// last answer (live or cached), rolled over to a new week, minus the free expenses still waiting in the PERSISTED
// offline queue (they are tagged when queued, so a restart offline cannot promise more than the server will take).
// `noteAllowanceUsed` counts a confirmed save down at once and asks the server for the real number; a flush that
// takes tagged rows off the queue (lib/access/allowanceQueueEvents) moves the count the same way, says
// access_allowance_used once per row and re-reads; a refusal that carries the hint 'allowance_used'
// (handleServerRefusal) zeroes the count and opens the membership screen with that reason. The app never grants more
// than the server would: a stale "some left" ends in that refusal, never in a lost row.
//
// A read never overwrites a newer write (F5): prepareOffer and start bump a
// write sequence when they apply the server's answer (not one read back from the
// cache when the call failed), and a read that began before the latest write drops
// its result. A purchase or redemption that lands while a read is already under
// way chains one more read after it, since that read may predate the change.
// prepareOffer and start also check, after each await, that the signed-in account
// is still the one they began for; if not, the answer is dropped (R8).

import { router, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessContext, type AccessOpenReason, type AccessValue, type AccessWorkKind } from './accessValue';
import { AppState, DeviceEventEmitter } from 'react-native';
import { useAuth } from './AuthContext';
import { useNetwork } from './NetworkContext';
import { isAccessPilotEnabled } from '../lib/featureFlags';
import { getSubscriptionStatus, syncServerEntitlementNow } from '../lib/subscription';
import { notifySubscriptionsChanged, subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import {
    ACCESS_GRANT_MS,
    ACCESS_RETRY_DELAYS_MS,
    capabilitiesFor,
    consumeAllowance,
    derivedAllowance,
    estimateServerNow,
    expiredAllowanceView,
    isPendingAccessState,
    isPilotPhase,
    manualExpenseDoor,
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
import { reuseLastGoodHint } from '../lib/access/storefrontHint';
import { getNotificationPermissionState, type NotificationPermissionState } from '../lib/notificationPermission';
import { cancelAccessReminders, scheduleAccessReminders } from '../lib/access/accessNotifications';
import { emitAccessEvent } from '../lib/access/accessEvents';
import { clearAccessMilestones } from '../lib/access/accessMilestones';
import { PAYWALL_COMMIT_GRACE_MS, PAYWALL_PENDING_WAIT_MS, setAccessGateRegistry } from '../lib/access/accessGateRegistry';
import { devFixturePhase, fixtureState, setDevFixture, subscribeDevFixture, type FixturePhase } from '../lib/access/devFixture';
import { countAccessBlocked, countQueuedAllowanceUses, flushQueueSafe } from '../lib/offlineQueue';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';
import { subscribeToAllowanceFlush } from '../lib/access/allowanceQueueEvents';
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
    // The end of a Pro window that is NOT a store subscription (a gift, a creator code): the membership screen names it.
    const [proUntil, setProUntil] = useState<number | null>(null);
    const [storefront, setStorefront] = useState<StorefrontHint>({ storefront: null, currency: null });
    const [tick, setTick] = useState(0);
    const lastUserRef = useRef<string | null>(null);
    const userIdRef = useRef<string | null>(userId);
    userIdRef.current = userId;
    // Pending-answer retries (P2) and the start attempt of this session.
    const [retryPending, setRetryPending] = useState(false);
    const retryAttemptRef = useRef(0);
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastGoodHintRef = useRef<StorefrontHint | null>(null);
    const [startFailed, setStartFailed] = useState(false);
    const [permission, setPermission] = useState<NotificationPermissionState | null>(null);
    const { isOnline } = useNetwork();
    // __DEV__-only synthetic states for visual review (lib/access/devFixture).
    const [fixture, setFixture] = useState<FixturePhase | null>(devFixturePhase());
    useEffect(() => subscribeDevFixture(() => setFixture(devFixturePhase())), []);
    const isFixture = enabled && fixture !== null;
    // One read at a time PER ACCOUNT: a switch never inherits the previous account's read.
    const inflight = useRef<{ userId: string; task: Promise<void>; seq: number } | null>(null);
    // Bumped each time prepareOffer / start applies its answer. A read that began before the latest bump is stale.
    const writeSeqRef = useRef(0);
    const lastWriteStateRef = useRef<AccessServerState | null>(null);
    const startPendingRef = useRef(false);
    const storefrontRef = useRef(storefront);
    storefrontRef.current = storefront;
    // Free weekly expenses (D26) already spoken for by rows waiting in the persisted offline queue, for this account.
    const [queuedAllowance, setQueuedAllowance] = useState(0);
    const queuedRef = useRef(0);
    // Bumped by every write to the count; a read of the queue that began before the latest write is stale and dropped.
    const queueSeqRef = useRef(0);
    // access_allowance_used events owed for rows a flush took before the allowance answer was known (cold start).
    const unreportedUsedRef = useRef(0);

    const apply = useCallback((next: AccessServerState, mono: number, cached: boolean) => {
        setState(next);
        setFetchedAtMono(mono);
        setFromCache(cached);
    }, []);

    // Notification permission, read without prompting. A change (the OS prompt,
    // Settings) re-runs the reminder scheduling below (P7).
    const readPermission = useCallback(async (): Promise<NotificationPermissionState> => {
        const next = await getNotificationPermissionState();
        setPermission(prev => (prev === next ? prev : next));
        return next;
    }, []);
    const readPermissionRef = useRef(readPermission);
    readPermissionRef.current = readPermission;

    const clearRetryTimer = useCallback(() => {
        if (retryTimerRef.current) {
            clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
    }, []);

    const runRefreshRef = useRef<(resetRetries: boolean, afterChange?: boolean) => Promise<void>>(async () => {});

    /** After a read: ask again (bounded) while the answer is "not decided yet", else settle. */
    const scheduleRetry = useCallback((pendingAnswer: boolean) => {
        clearRetryTimer();
        if (!pendingAnswer) {
            retryAttemptRef.current = 0;
            setRetryPending(false);
            return;
        }
        const delay = ACCESS_RETRY_DELAYS_MS[retryAttemptRef.current];
        if (delay === undefined) {
            // Out of retries: settle on whatever is known; foreground and reconnect start a fresh set.
            setRetryPending(false);
            return;
        }
        retryAttemptRef.current += 1;
        setRetryPending(true);
        retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            void runRefreshRef.current(false);
        }, delay);
    }, [clearRetryTimer]);

    /**
     * Read the server. `afterChange`: something that this read could not have seen (a purchase,
     * a redemption) just happened, so a read already under way is not enough: wait for it, then read once more.
     */
    const runRefresh = useCallback(async (resetRetries: boolean, afterChange = false) => {
        if (!enabled || !userId || isFixture) return;
        if (resetRetries) retryAttemptRef.current = 0;
        const running = inflight.current;
        // A read that began before the latest write is stale: joining it would hand the caller an old answer.
        if (running?.userId === userId && running.seq === writeSeqRef.current) {
            if (!afterChange) return running.task;
            await running.task.catch(() => {});
            if (userIdRef.current !== userId) return;
            // Someone may have started a read meanwhile; it began after the change, so it will do.
            const next = inflight.current;
            if (next?.userId === userId) return next.task;
        }
        const seqAtStart = writeSeqRef.current;
        const task = (async () => {
            let pendingAnswer = false;
            try {
                const [fresh, sub] = await Promise.all([
                    loadStorefrontHint().catch((): StorefrontHint => ({ storefront: null, currency: null })),
                    getSubscriptionStatus().catch(() => null),
                ]);
                // A slow or failed store lookup reuses the last good hint instead of asking with nothing.
                const hint = reuseLastGoodHint(fresh, lastGoodHintRef.current);
                if (hint.currency) lastGoodHintRef.current = hint;
                const res = await fetchAccessState(userId, hint);
                // The account changed while this was in flight: its answer is not for this one.
                if (userIdRef.current !== userId) return;
                setStorefront(hint);
                setStorePro(!!sub?.isPro && sub.source === 'revenuecat');
                setProUntil(sub?.isPro && sub.source !== 'revenuecat' && sub.expiresAt ? sub.expiresAt.getTime() : null);
                if (writeSeqRef.current !== seqAtStart) {
                    // prepareOffer / start applied a newer answer while this read was in flight: this one
                    // predates it and would put the old state (no grant) back over the new one. The retry
                    // schedule follows the newer answer, and must still be settled below (never left "pending").
                    pendingAnswer = isPendingAccessState(lastWriteStateRef.current);
                } else if (res.ok) {
                    apply(res.state, res.fetchedAtMono, res.fromCache);
                    pendingAnswer = !res.fromCache && isPendingAccessState(res.state);
                    if (!res.fromCache && res.state.member && res.state.entitled && res.state.grant) {
                        void refreshOfflineLease(userId);
                    }
                } else if (res.reason === 'not_deployed') {
                    // Backend not migrated here: legacy rules, no pilot surfaces.
                    setState(null);
                } else {
                    // Offline or an error with nothing cached: not "no", ask again.
                    pendingAnswer = true;
                }
            } finally {
                if (userIdRef.current === userId) {
                    setLoading(false);
                    scheduleRetry(pendingAnswer);
                }
            }
        })();
        const mine = { userId, task, seq: seqAtStart };
        inflight.current = mine;
        try { await task; } finally { if (inflight.current === mine) inflight.current = null; }
    }, [enabled, userId, apply, isFixture, scheduleRetry]);
    runRefreshRef.current = runRefresh;

    const refresh = useCallback(() => runRefresh(false), [runRefresh]);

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
        clearRetryTimer();
        retryAttemptRef.current = 0;
        setRetryPending(false);
        setStartFailed(false);
        setState(null);
        setFromCache(false);
        setStorePro(false);
        setProUntil(null);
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
        return () => { cancelled = true; clearRetryTimer(); };
    }, [enabled, userId, refresh, apply, isFixture, fixture, clearRetryTimer]);

    // Foreground, purchases and redemptions re-read the server. Coming back to
    // the app starts a fresh bounded set of retries; a purchase or redemption
    // does not (it either settles the answer or leaves it as it was).
    useEffect(() => {
        if (!enabled) return;
        const sub = AppState.addEventListener('change', s => {
            if (s !== 'active') return;
            void runRefreshRef.current(true);
            void readPermissionRef.current();
        });
        // A purchase or redemption can land while a read is already in flight; that read may predate it.
        const unsub = subscribeToSubscriptionChanges(() => { void runRefreshRef.current(false, true); });
        return () => { sub.remove(); unsub(); };
    }, [enabled]);

    // Back online while an answer is still pending: ask now, not at the next timer.
    const wasOnlineRef = useRef(isOnline);
    useEffect(() => {
        const was = wasOnlineRef.current;
        wasOnlineRef.current = isOnline;
        if (!enabled || !userId || isFixture || !isOnline || was) return;
        // An answer read from this device's cache while offline is stale by definition: ask for the real one.
        if (retryPending || fromCache || !state || isPendingAccessState(state)) void runRefreshRef.current(true);
    }, [isOnline, enabled, userId, isFixture, retryPending, fromCache, state]);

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

    // The free weekly allowance as it stands now (D26), through the one derived view (accessPolicy.derivedAllowance):
    // the server's last answer rolled over to the new week, minus the free expenses waiting in the offline queue.
    // `tick` re-evaluates it across the Sunday midnight.
    const expiredAllowance = useMemo(
        () => derivedAllowance({ state, phase, now: serverNow(), queued: queuedAllowance }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [state, serverNow, tick, phase, queuedAllowance],
    );
    // The SERVER'S room this week (queue not subtracted): whether kept rows may be tried again.
    const serverAllowance = useMemo(
        () => derivedAllowance({ state, phase, now: serverNow() }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [state, serverNow, tick, phase],
    );

    // The week ends while the app is open: Pro status must follow at once, not on
    // the next foreground (otherwise Pro screens stay unlocked while the server
    // refuses). Fires once per transition into 'expired'.
    const prevPhase = useRef<AccessPhase>(phase);
    useEffect(() => {
        const was = prevPhase.current;
        prevPhase.current = phase;
        if (phase === 'expired' && (was === 'active' || was === 'ending_soon')) notifySubscriptionsChanged();
    }, [phase]);

    // The current notification permission is part of "can a reminder be sent".
    useEffect(() => {
        if (!enabled || !userId || isFixture) return;
        void readPermission();
    }, [enabled, userId, isFixture, phase, readPermission]);

    // Reminders follow the grant; a purchase or any other access cancels them.
    // They also re-run when notification permission changes (the OS prompt on the
    // start notice, Settings), not only on the next server read (P7).
    useEffect(() => {
        if (!enabled || !state || fromCache || isFixture) return;
        if ((phase === 'active' || phase === 'ending_soon') && state.grant) {
            // Never mentions the weekly allowance (D26): a note scheduled now is shown days later, after the operator's
            // switch may have changed. Only live screens that read the server's switch promise it.
            void scheduleAccessReminders(state.grant, serverNow()).then(outcome =>
                emitAccessEvent('access_reminder_schedule', { outcome, phase }));
        } else if (phase === 'subscribed' || phase === 'not_in_pilot') {
            void cancelAccessReminders();
        }
        // `permission` only re-triggers the schedule; scheduleAccessReminders reads it itself.
    }, [enabled, state, fromCache, phase, serverNow, isFixture, permission]);

    // Right after the OS prompt: read permission and schedule now, rather than
    // waiting for the effect above to notice.
    const stateRef = useRef(state);
    stateRef.current = state;
    const phaseRef = useRef(phase);
    phaseRef.current = phase;
    const serverNowRef = useRef(serverNow);
    serverNowRef.current = serverNow;
    const syncReminders = useCallback(async () => {
        await readPermission();
        const st = stateRef.current;
        const ph = phaseRef.current;
        if (!enabled || isFixture || !st?.grant || (ph !== 'active' && ph !== 'ending_soon')) return;
        const outcome = await scheduleAccessReminders(st.grant, serverNowRef.current());
        emitAccessEvent('access_reminder_schedule', { outcome, phase: ph });
    }, [enabled, isFixture, readPermission]);

    const prepareOffer = useCallback(async () => {
        if (!enabled || !userId) return null;
        if (isFixture && fixture) {
            const next = fixture === 'eligible' ? 'not_started' : fixture;
            if (next !== fixture) setDevFixture({ phase: next });
            const st = fixtureState(next, Date.now());
            apply(st, monoNow(), false);
            return st;
        }
        // A new attempt: the fallback card waits for its outcome.
        setStartFailed(false);
        const fresh = await loadStorefrontHint().catch((): StorefrontHint => storefrontRef.current);
        // The account changed while the store was asked: nothing below is for this one (R8).
        if (userIdRef.current !== userId) return null;
        const hint = reuseLastGoodHint(fresh, lastGoodHintRef.current);
        if (hint.currency) lastGoodHintRef.current = hint;
        setStorefront(hint);
        const res = await prepareAccessOffer(userId, hint);
        if (userIdRef.current !== userId) return null;
        if (res.ok) {
            // Only the server's own answer is a write. One read from this device's cache (the call failed
            // and the last good answer stood in) must not make a read that is still in flight look stale (R7).
            if (!res.fromCache) {
                writeSeqRef.current += 1;
                lastWriteStateRef.current = res.state;
            }
            apply(res.state, res.fetchedAtMono, res.fromCache);
            return res.state;
        }
        setStartFailed(true);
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
        // The account changed while the start was in flight: its answer is not for this one (R8). The
        // result handed back is the neutral failure, never a "started" for someone who did not start.
        if (userIdRef.current !== userId) return { ok: false, status: 'error', state: null };
        if (res.ok) {
            writeSeqRef.current += 1;
            lastWriteStateRef.current = res.state;
            apply(res.state, res.fetchedAtMono, false);
            void refreshOfflineLease(userId);
            // Pro status (useSubscription / ProStatusContext) re-reads the
            // profile now, so Pro doors open at once instead of on next foreground.
            notifySubscriptionsChanged();
        } else {
            if (res.state) {
                writeSeqRef.current += 1;
                lastWriteStateRef.current = res.state;
                apply(res.state, monoNow(), false);
            }
            setStartFailed(true);
        }
        return res;
    }, [enabled, userId, apply, isFixture]);

    const noteStartFailed = useCallback(() => setStartFailed(true), []);

    const openStart = useCallback((source: string) => {
        navigate(`/access/start?source=${encodeURIComponent(source)}`);
    }, []);
    const openSubscribe = useCallback((source: string, reason?: AccessOpenReason) => {
        navigate(`/access?source=${encodeURIComponent(source)}${reason ? `&reason=${reason}` : ''}`);
    }, []);

    // The server's enforcement switch decides whether an ended / unstarted week
    // blocks anything; unknown state keeps the conservative default.
    const serverEnforces = state ? state.enforcementEnabled : true;
    const capabilities = useMemo(() => capabilitiesFor(phase, serverEnforces), [phase, serverEnforces]);

    // The allowance for a member who is expired now and whom it applies to; null = today's strict rules (D26).
    const allowanceView = useMemo(
        () => expiredAllowanceView(phase, state?.enforcementEnabled, expiredAllowance),
        [phase, state?.enforcementEnabled, expiredAllowance],
    );

    const requireAccess = useCallback((kind: AccessWorkKind, trigger: string): boolean => {
        const manual = kind === 'manualExpense';
        const door = manual ? manualExpenseDoor(phase, serverEnforces, expiredAllowance) : capabilities[kind];
        if (door === 'allow') return true;
        // A manual expense is core work for the gate event: the catalogue's kinds are coreWrite and premium.
        emitAccessEvent('access_gate_shown', { kind: manual ? 'coreWrite' : kind, phase, door, trigger });
        if (door === 'start') openStart(trigger);
        else if (door === 'subscribe') {
            // The allowance is on and this week's are gone: the membership screen says so first.
            const usedUp = manual && !!allowanceView && allowanceView.remaining <= 0;
            if (usedUp) emitAccessEvent('access_allowance_exhausted', { via: 'gate', trigger });
            openSubscribe(trigger, usedUp ? 'allowance_used' : undefined);
        }
        // 'wait': access is still being read; the caller keeps its draft and
        // shows its own "checking" state. Kick a refresh.
        else void refresh();
        return false;
    }, [capabilities, phase, serverEnforces, expiredAllowance, allowanceView, openStart, openSubscribe, refresh]);

    /**
     * One free expense of the server's count is now spoken for: move the cached answer down by one, and return how many
     * are left as the gate and the quiet line see them (the same derived view, so the toast cannot disagree). The base is
     * the server's room WITHOUT the queue (derivedAllowance, queued 0): the queue is subtracted on top, from the ref.
     * 'unknown': nothing has been read yet (the answer may still say it applies). 'none': there is no allowance to count
     * (an older server, the switch off, or the member is not on it any more, e.g. they subscribed meanwhile).
     */
    const consumeOneAllowance = useCallback((): { remaining: number } | 'unknown' | 'none' => {
        const current = stateRef.current;
        if (!current) return 'unknown';
        const now = serverNowRef.current();
        const base = derivedAllowance({ state: current, phase: phaseRef.current, now });
        if (!base || !base.enabled || !base.applies) return 'none';
        const next = consumeAllowance(base, now);
        stateRef.current = { ...current, expiredAllowance: next }; // two quick saves count twice, before React renders the first
        setState(prev => (prev ? { ...prev, expiredAllowance: next } : prev));
        return { remaining: Math.max(0, next.remaining - queuedRef.current) };
    }, []);

    /**
     * A free expense was saved and the server has it. Counts it down at once so the line, the toast and the next Save
     * agree before the server is asked, tells analytics, and re-reads the server, whose number replaces this one. (A save
     * that is only queued is not counted here: it is tagged in the queue, and the queue is what the count subtracts.)
     */
    const noteAllowanceUsed = useCallback((): number | null => {
        const consumed = consumeOneAllowance();
        if (typeof consumed === 'string') return null;
        emitAccessEvent('access_allowance_used', { remaining: consumed.remaining });
        // afterChange: a read already in flight began before this row and would put the old count back.
        void runRefreshRef.current(false, true);
        return consumed.remaining;
    }, [consumeOneAllowance]);

    /** Something the server's count could not have seen was just written (an Undo or a rollback deleting a free expense): read it again. */
    const refreshAfterChange = useCallback(() => runRefresh(false, true), [runRefresh]);

    // The free expenses waiting in the persisted offline queue (D26). Read when the account is known (a restart offline
    // included) and whenever the queue changes; a write by the flush report below drops any read begun before it.
    const recountQueued = useCallback(async () => {
        if (!enabled || !userId || isFixture) return;
        queueSeqRef.current += 1;
        const seq = queueSeqRef.current;
        const n = await countQueuedAllowanceUses(userId);
        if (seq !== queueSeqRef.current || userIdRef.current !== userId) return;
        queuedRef.current = n;
        setQueuedAllowance(n);
    }, [enabled, userId, isFixture]);
    useEffect(() => {
        queueSeqRef.current += 1;
        queuedRef.current = 0;
        unreportedUsedRef.current = 0;
        setQueuedAllowance(0);
        if (!enabled || !userId || isFixture) return;
        void recountQueued();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, () => { void recountQueued(); });
        return () => sub.remove();
    }, [enabled, userId, isFixture, recountQueued]);

    // A flush took free expenses off the queue because the server has them (lib/access/allowanceQueueEvents). One row at a
    // time, the count the queue held and the cached answer move together, so the number on screen does not jump; each row
    // the server took NOW is one access_allowance_used (rows it already had were counted when they were inserted). Then
    // the real number is read.
    useEffect(() => {
        if (!enabled || !userId || isFixture) return;
        return subscribeToAllowanceFlush(report => {
            if (report.userId !== userId) return;
            const settled = report.inserted + report.alreadyThere;
            if (settled <= 0) return;
            queueSeqRef.current += 1;
            for (let i = 0; i < settled; i += 1) {
                queuedRef.current = Math.max(0, queuedRef.current - 1);
                const consumed = consumeOneAllowance();
                if (i >= report.inserted || consumed === 'none') continue;
                if (consumed === 'unknown') unreportedUsedRef.current += 1; // answered later, below
                else emitAccessEvent('access_allowance_used', { remaining: consumed.remaining });
            }
            setQueuedAllowance(queuedRef.current);
            void runRefreshRef.current(false, true);
        });
    }, [enabled, userId, isFixture, consumeOneAllowance]);

    // Rows a flush took before the allowance answer was known (a cold start: the sync runs before the first read) are
    // reported once it is, with the count as it then stands.
    useEffect(() => {
        const owed = unreportedUsedRef.current;
        if (owed <= 0 || !state) return;
        unreportedUsedRef.current = 0;
        const now = derivedAllowance({ state, phase: phaseRef.current, now: serverNowRef.current(), queued: queuedRef.current });
        // Only for a member the allowance applies to now: a row that was sent after they subscribed used no slot.
        if (!now || !now.enabled || !now.applies) return;
        for (let i = 0; i < owed; i += 1) emitAccessEvent('access_allowance_used', { remaining: now.remaining });
    }, [state]);

    const scanAdmission = useCallback(async (): Promise<string | null> => {
        if (!enabled || !userId || isFixture) return null;
        return requestScanAdmission();
    }, [enabled, userId, isFixture]);

    const handleServerRefusal = useCallback((trigger: string, opts?: { allowanceUsed?: boolean }) => {
        const action = refusalAction(phase);
        emitAccessEvent('access_gate_shown', { kind: 'coreWrite', phase, door: action === 'reconcile' ? 'wait' : action, trigger });
        if (action === 'start') { openStart(trigger); return; }
        if (action === 'subscribe') {
            if (opts?.allowanceUsed) {
                // The server says this week's free expenses are gone: show that now, and read the real count.
                emitAccessEvent('access_allowance_exhausted', { via: 'server', trigger });
                setState(prev => {
                    const a = prev?.expiredAllowance;
                    return prev && a ? { ...prev, expiredAllowance: { ...a, enabled: true, applies: true, remaining: 0, usedThisWeek: Math.max(a.usedThisWeek, a.perWeek) } } : prev;
                });
                void runRefreshRef.current(false, true);
                openSubscribe(trigger, 'allowance_used');
                return;
            }
            openSubscribe(trigger);
            return;
        }
        void (async () => {
            const synced = await syncServerEntitlementNow();
            await refresh();
            if (synced) await flushQueueSafe(supabase, undefined, { retryAccessBlocked: true, ignoreBackoff: true, trigger: 'unknown' });
        })();
    }, [phase, openStart, openSubscribe, refresh]);

    // The home-screen widget must not keep showing a figure that can no longer
    // be kept current (expired / not started): it shows "Open Stash" instead.
    useEffect(() => {
        // Only while the server really refuses new work: with enforcement off (a
        // soft pilot, the operator's pause) nothing else is restricted either, so
        // the figure keeps being kept current (D12, P-G11).
        const frozen = enabled && !isFixture && !!userId && (phase === 'expired' || phase === 'not_started') && serverEnforces;
        setWidgetAccessUnavailable(frozen ? userId : null);
    }, [enabled, isFixture, userId, phase, serverEnforces]);

    // Rows kept on the phone while access was missing go up once it is back. An expired member's kept expenses also try
    // again when a new week gives them free ones (D26); whatever the allowance cannot take stays kept.
    const entitledPhase = phase === 'active' || phase === 'ending_soon' || phase === 'subscribed';
    // The SERVER's room, not the room left after the kept rows themselves: a week that has 5 free and 5 kept rows must
    // still send them.
    const serverRoom = expiredAllowanceView(phase, state?.enforcementEnabled, serverAllowance);
    const allowanceRoom = !!serverRoom && serverRoom.remaining > 0;
    useEffect(() => {
        if (!enabled || !userId || !(entitledPhase || allowanceRoom) || fromCache || isFixture) return;
        void countAccessBlocked(userId).then(n => {
            if (n > 0) void flushQueueSafe(supabase, undefined, { retryAccessBlocked: true, ignoreBackoff: true, trigger: 'unknown' });
        });
    }, [enabled, userId, entitledPhase, allowanceRoom, fromCache, isFixture]);

    const grantStartedAt = state?.grant?.startedAt ?? null;

    // Pilot members never see the legacy multi-plan paywall: every Pro door
    // leads to the one monthly membership with the cohort's terms (E04). Plain
    // modules (lib/subscription helpers, ProPaywallModal) read the same
    // decisions through lib/access/accessGateRegistry.
    //
    // While the answer that decides this is not final (startPending: the first read
    // is running, or a "not decided yet" answer is being asked again) a Pro door
    // waits instead of guessing (F15): `pending` says so and `settle` re-reads for at
    // most PAYWALL_PENDING_WAIT_MS, then says whether the pilot's screens now answer
    // the door. An eligible account or one that has not started is sent to the
    // start screen; any other pilot phase to the membership screen; the rest keep
    // the legacy paywall.
    const refreshRef = useRef(refresh);
    refreshRef.current = refresh;
    useEffect(() => {
        if (!enabled) return;
        setAccessGateRegistry({
            door: kind => capabilities[kind],
            // One predicate for both ways a Pro door reaches the pilot (this, and settle below): openFor already
            // sends an eligible account to the start screen, so it is a pilot phase for the door too (R6).
            redirectsPaywall: () => isPilotPhase(phase),
            openFor: trigger => {
                if (phase === 'not_started' || phase === 'eligible') openStart(trigger);
                else openSubscribe(trigger);
            },
            status: () => ({ phase, grantStartedAt: grantStartedAt }),
            pending: () => startPendingRef.current,
            settle: () => new Promise<boolean>(resolve => {
                let done = false;
                let deadline: ReturnType<typeof setTimeout> | undefined;
                let grace: ReturnType<typeof setTimeout> | undefined;
                const finish = () => {
                    if (done) return;
                    done = true;
                    clearTimeout(deadline);
                    clearTimeout(grace);
                    resolve(isPilotPhase(phaseRef.current));
                };
                deadline = setTimeout(finish, PAYWALL_PENDING_WAIT_MS);
                // The read resolves a beat before React commits what it found; phaseRef follows the commit.
                const afterRead = () => { grace = setTimeout(finish, PAYWALL_COMMIT_GRACE_MS); };
                Promise.resolve(refreshRef.current()).then(afterRead, afterRead);
            }),
        });
        return () => setAccessGateRegistry(null);
    }, [enabled, phase, capabilities, openStart, openSubscribe, grantStartedAt]);

    // Home's arrival signals (hooks/useFirstUse is Home's; these are the access half).
    const armedPhase = phase === 'eligible' || phase === 'not_started';
    const autoStartArmed = enabled && !!userId && armedPhase && !startFailed;
    const startPending = enabled && !!userId && !isFixture && ((loading && !state) || retryPending);
    startPendingRef.current = startPending;

    const value = useMemo<AccessValue>(() => ({
        enabled,
        phase,
        state,
        grant: state?.grant ?? null,
        capabilities,
        expiredAllowance,
        fromCache,
        serverNow,
        storefront,
        refresh,
        refreshAfterChange,
        autoStartArmed,
        startPending,
        startFailed,
        noteStartFailed,
        storeSubscribed: storePro,
        proUntil,
        syncReminders,
        prepareOffer,
        start,
        requireAccess,
        openStart,
        openSubscribe,
        handleServerRefusal,
        noteAllowanceUsed,
        requestScanAdmission: scanAdmission,
    }), [enabled, phase, state, capabilities, expiredAllowance, fromCache, serverNow, storefront, refresh, refreshAfterChange, autoStartArmed, startPending, startFailed, noteStartFailed, storePro, proUntil, syncReminders, prepareOffer, start, requireAccess, openStart, openSubscribe, handleServerRefusal, noteAllowanceUsed, scanAdmission]);

    return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export { useAccess } from './accessValue';
