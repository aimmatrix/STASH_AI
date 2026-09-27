/**
 * True while Home should stay quiet: the account is under 72h old
 * (useInFirstDays), or it has not yet opened the app on
 * MIN_ACTIVE_DAYS_FOR_ASKS distinct days (hasEnoughActiveDays, which also
 * lets an established, activated account through).
 *
 * Retention plan 2026-09-27, D3: 72 hours was too short. Someone who opens
 * the app on day 4 for only the second time still got the roast, what's new,
 * the weekly recap and the hints on top of the one thing we ask them to do.
 * Auto-presented prompts now wait for the fifth active day, the same bar the
 * review ask and the PMF survey already use.
 *
 * Holds (true) until the active-day count is known for this account, so a
 * prompt never flashes up and then disappears. Re-read whenever the app becomes
 * active, the same moment AuthContext records the day.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { hasEnoughActiveDays, MIN_ACTIVE_DAYS_FOR_ASKS } from '../lib/firstDaysGate';
import { useInFirstDays } from './useInFirstDays';

type Answer = { userId: string | undefined; enough: boolean };

/** Pure: the quiet-days rule, for the hook and its tests. */
export function isInQuietDays(inFirstDays: boolean, enoughActiveDays: boolean | null): boolean {
    return inFirstDays || enoughActiveDays !== true;
}

export function useInQuietDays(): boolean {
    const { user } = useAuth();
    const userId = user?.id;
    const inFirstDays = useInFirstDays();
    const [answer, setAnswer] = useState<Answer | null>(null);

    useEffect(() => {
        if (!userId) return;
        let live = true;
        const read = () => {
            void hasEnoughActiveDays(MIN_ACTIVE_DAYS_FOR_ASKS, { userId })
                .then((enough) => { if (live) setAnswer({ userId, enough }); })
                .catch(() => {});
        };
        read();
        const sub = AppState.addEventListener('change', (status) => {
            if (status === 'active') read();
        });
        return () => {
            live = false;
            sub.remove();
        };
    }, [userId]);

    return isInQuietDays(inFirstDays, answer && answer.userId === userId ? answer.enough : null);
}
