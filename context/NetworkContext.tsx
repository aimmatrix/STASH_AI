/**
 * NetworkContext — provides app-wide connectivity state & offline queue status.
 *
 * Usage:
 *   const { isOnline, pendingCount } = useNetwork();
 */
import NetInfo from '@react-native-community/netinfo';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getPendingCount } from '../lib/offlineQueue';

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

export function NetworkProvider({ children }: { children: React.ReactNode }) {
    const [isOnline, setIsOnline] = useState(true);
    const [pendingCount, setPendingCount] = useState(0);

    // Listen for connectivity changes
    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            const online = !!(state.isConnected && state.isInternetReachable !== false);
            setIsOnline(online);
        });

        // Initial check
        NetInfo.fetch().then((state) => {
            setIsOnline(!!(state.isConnected && state.isInternetReachable !== false));
        });

        return () => unsubscribe();
    }, []);

    // Refresh pending count on mount and when connectivity changes
    const refreshPendingCount = useCallback(async () => {
        const count = await getPendingCount();
        setPendingCount(count);
    }, []);

    useEffect(() => {
        refreshPendingCount();
    }, [isOnline, refreshPendingCount]);

    return (
        <NetworkContext.Provider value={{ isOnline, pendingCount, refreshPendingCount }}>
            {children}
        </NetworkContext.Provider>
    );
}

export function useNetwork() {
    return useContext(NetworkContext);
}
