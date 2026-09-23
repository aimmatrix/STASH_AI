/**
 * True while the signed-in account is under 72h old (lib/firstDaysGate.ts).
 * Recomputed when user?.created_at changes and whenever the app becomes
 * active — never on a timer, so a guard never flips mid-screen.
 *
 * Keyed on user?.created_at, never the `user` object: AuthContext re-issues
 * `user` on every token refresh.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { isInFirstDays } from '../lib/firstDaysGate';

export function useInFirstDays(): boolean {
    const { user } = useAuth();
    const createdAt = user?.created_at;
    const [inFirstDays, setInFirstDays] = useState(() => isInFirstDays(createdAt));

    useEffect(() => {
        setInFirstDays(isInFirstDays(createdAt));
        const sub = AppState.addEventListener('change', (status) => {
            if (status === 'active') setInFirstDays(isInFirstDays(createdAt));
        });
        return () => sub.remove();
    }, [createdAt]);

    return inFirstDays;
}
