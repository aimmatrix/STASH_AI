/**
 * NetworkContext — provides app-wide connectivity state & offline queue status.
 *
 * Usage:
 *   const { isOnline, pendingCount } = useNetwork();
 */
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { getNetworkState, noteNetworkState } from '../lib/analyticsBus';
import { getPendingCount } from '../lib/offlineQueue';
import { getSupabaseProbeUrl } from '../lib/networkProbeUrl';

interface NetworkContextType {
    /** true when device has an active internet connection */
    isOnline: boolean;
    /** Number of transactions waiting to sync */
    pendingCount: number;
    /** Manually refresh the pending count (call after enqueue / flush) */
    refreshPendingCount: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextType>({
    isOnline: true,
    pendingCount: 0,
    refreshPendingCount: async () => {},
});

// Grace period before trusting an "offline" signal on cold start. NetInfo often
// reports isConnected=null / isInternetReachable=null briefly while the OS
// probes the network, which previously flashed the "No internet" banner for
// the first second or two after launch.
const OFFLINE_DEBOUNCE_MS = 3500;

// How long to suppress offline events after the app returns to foreground.
// The OS briefly drops the radio while re-waking, causing a false-offline blip.
const RESUME_GRACE_MS = 3000;

/**
 * The `net` analytics context (lib/analyticsBus): 'online' / 'offline' as the
 * banner settles them, 'unknown' while NetInfo has not answered (null/null).
 * In memory only; events read it synchronously, never NetInfo. Never throws
 * into the connectivity handling.
 */
function noteNet(isOnline: boolean | undefined): void {
    try {
        noteNetworkState(isOnline);
    } catch {
        // Analytics only.
    }
}

/**
 * An offline signal not trusted yet (inside the debounce or the resume grace):
 * a settled 'online' becomes 'unknown'; a settled 'offline' stays offline.
 */
function noteNetUnconfirmedOffline(): void {
    try {
        if (getNetworkState() !== 'offline') noteNetworkState(undefined);
    } catch {
        // Analytics only.
    }
}

// Returns true for confirmed-offline only. Unknown (null) states are treated
// as online so we don't flash the banner during cold-start network probing.
function deriveOnline(state: NetInfoState): boolean {
    if (state.isConnected === false) return false;
    if (state.isInternetReachable === false) return false;
    return true;
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
    const [isOnline, setIsOnline] = useState(true);
    const [pendingCount, setPendingCount] = useState(0);
    const offlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inResumeGraceRef = useRef(false);
    const resumeGraceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const probeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Listen for connectivity changes
    useEffect(() => {
        const clearOfflineTimer = () => {
            if (offlineTimerRef.current) {
                clearTimeout(offlineTimerRef.current);
                offlineTimerRef.current = null;
            }
        };

        const applyState = (state: NetInfoState) => {
            const online = deriveOnline(state);
            if (online) {
                clearOfflineTimer();
                // A null/null probe is "online" for the banner only.
                noteNet(state.isConnected == null && state.isInternetReachable == null ? undefined : true);
                setIsOnline(true);
                return;
            }
            // During foreground-resume grace period, suppress offline events.
            // The OS briefly drops the radio while re-waking; ignore the blip.
            if (inResumeGraceRef.current) {
                noteNetUnconfirmedOffline();
                return;
            }
            // Debounce the transition to offline so transient cold-start /
            // handoff blips don't flash the banner.
            if (offlineTimerRef.current) return;
            noteNetUnconfirmedOffline();
            offlineTimerRef.current = setTimeout(() => {
                offlineTimerRef.current = null;
                noteNet(false);
                setIsOnline(false);
            }, OFFLINE_DEBOUNCE_MS);
        };

        const unsubscribe = NetInfo.addEventListener(applyState);
        NetInfo.fetch().then(applyState);

        return () => {
            clearOfflineTimer();
            unsubscribe();
        };
    }, []);

    // AppState listener: start a grace period when the app returns to foreground.
    // During grace, NetInfo offline events are suppressed; active HEAD probes
    // confirm real connectivity and clear the grace early if the network is up.
    useEffect(() => {
        const supabaseUrl = getSupabaseProbeUrl();
        if (!supabaseUrl) {
            return;
        }

        const probe = async () => {
            try {
                const r = await fetch(`${supabaseUrl}/rest/v1/`, { method: 'HEAD' });
                // 401 is fine — it means we reached the server
                if (r.ok || r.status === 401) {
                    inResumeGraceRef.current = false;
                    noteNet(true);
                    setIsOnline(true);
                }
            } catch {
                // still offline — keep grace active until timeout
            }
        };

        const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
            if (next === 'active') {
                // Entering foreground — start grace period
                inResumeGraceRef.current = true;
                if (resumeGraceTimeoutRef.current) clearTimeout(resumeGraceTimeoutRef.current);
                // Clear any probe interval still running from a previous resume.
                // Without this, re-foregrounding within RESUME_GRACE_MS orphans the
                // prior setInterval (its only clearer was the grace timeout we just
                // cancelled above), leaking a 1s Supabase HEAD probe forever — one
                // more leaked per rapid re-foreground.
                if (probeIntervalRef.current) clearInterval(probeIntervalRef.current);

                // Probe immediately and every 1s while grace is active
                probe();
                probeIntervalRef.current = setInterval(probe, 1000);

                resumeGraceTimeoutRef.current = setTimeout(() => {
                    inResumeGraceRef.current = false;
                    if (probeIntervalRef.current) {
                        clearInterval(probeIntervalRef.current);
                        probeIntervalRef.current = null;
                    }
                    resumeGraceTimeoutRef.current = null;
                }, RESUME_GRACE_MS);
            }
        });

        return () => {
            sub.remove();
            if (resumeGraceTimeoutRef.current) clearTimeout(resumeGraceTimeoutRef.current);
            if (probeIntervalRef.current) {
                clearInterval(probeIntervalRef.current);
                probeIntervalRef.current = null;
            }
        };
    }, []);

    // Refresh pending count on mount and when connectivity changes
    const refreshPendingCount = useCallback(async () => {
        const count = await getPendingCount();
        setPendingCount(count);
    }, []);

    useEffect(() => {
        refreshPendingCount();
    }, [isOnline, refreshPendingCount]);

    // Stable value identity — only changes when connectivity / pending count
    // actually change, so consumers don't re-render when an ancestor does.
    const value = useMemo(
        () => ({ isOnline, pendingCount, refreshPendingCount }),
        [isOnline, pendingCount, refreshPendingCount],
    );

    return (
        <NetworkContext.Provider value={value}>
            {children}
        </NetworkContext.Provider>
    );
}

export function useNetwork() {
    return useContext(NetworkContext);
}
