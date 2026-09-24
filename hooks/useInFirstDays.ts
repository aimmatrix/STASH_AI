/**
 * True while the signed-in account is under 72h old (lib/firstDaysGate.ts).
 * Recomputed when user?.created_at changes and whenever the app becomes
 * active — never on a timer, so a guard never flips mid-screen.
 *
 * A new account (sign-up, sign-in) is answered in the SAME render that first
 * sees it, not in an effect afterwards. app/_layout.tsx mounts the Face ID
 * vault on that render: a one-render lag handed it the previous answer (false
 * for "no user"), so the vault started locked and its lock card flashed over
 * the onboarding save screen until the preference loaded.
 *
 * Keyed on user?.created_at, never the `user` object: AuthContext re-issues
 * `user` on every token refresh.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { isInFirstDays } from '../lib/firstDaysGate';

type Answer = { createdAt: string | undefined; inFirstDays: boolean };

export function useInFirstDays(): boolean {
    const { user } = useAuth();
    const createdAt = user?.created_at;
    const [answer, setAnswer] = useState<Answer>(() => ({ createdAt, inFirstDays: isInFirstDays(createdAt) }));

    // A different account: answer now, during this render (React's pattern for
    // state derived from a changed input; React re-renders this component
    // before any child sees the old answer).
    let current = answer;
    if (answer.createdAt !== createdAt) {
        current = { createdAt, inFirstDays: isInFirstDays(createdAt) };
        setAnswer(current);
    }

    useEffect(() => {
        const sub = AppState.addEventListener('change', (status) => {
            if (status === 'active') setAnswer({ createdAt, inFirstDays: isInFirstDays(createdAt) });
        });
        return () => sub.remove();
    }, [createdAt]);

    return current.inFirstDays;
}
