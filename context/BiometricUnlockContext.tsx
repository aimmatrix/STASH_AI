/**
 * BiometricUnlockContext
 *
 * Provides a lightweight pub/sub mechanism so any screen can be notified the
 * moment BiometricVault transitions from locked → unlocked.
 *
 * Usage:
 *   const { subscribe } = useBiometricUnlock();
 *   useEffect(() => subscribe(() => { /* run after unlock *\/ }), []);
 */
import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react';

type Listener = () => void;

interface BiometricUnlockContextValue {
    /** Register a one-shot listener that fires on the next unlock event. Returns an unsubscribe fn. */
    subscribe: (listener: Listener) => () => void;
    /** Called by BiometricVault (via _layout.tsx) each time the vault unlocks. */
    notifyUnlock: () => void;
}

const BiometricUnlockContext = createContext<BiometricUnlockContextValue | null>(null);

export function BiometricUnlockProvider({ children }: { children: React.ReactNode }) {
    const listenersRef = useRef<Set<Listener>>(new Set());

    const subscribe = useCallback((listener: Listener) => {
        listenersRef.current.add(listener);
        return () => {
            listenersRef.current.delete(listener);
        };
    }, []);

    const notifyUnlock = useCallback(() => {
        listenersRef.current.forEach(fn => fn());
    }, []);

    const value = useMemo(() => ({ subscribe, notifyUnlock }), [subscribe, notifyUnlock]);

    return (
        <BiometricUnlockContext.Provider value={value}>
            {children}
        </BiometricUnlockContext.Provider>
    );
}

export function useBiometricUnlock(): BiometricUnlockContextValue {
    const ctx = useContext(BiometricUnlockContext);
    if (!ctx) {
        // Return a no-op fallback so screens that mount outside the provider (e.g. auth flow) don't crash.
        return {
            subscribe: () => () => {},
            notifyUnlock: () => {},
        };
    }
    return ctx;
}
