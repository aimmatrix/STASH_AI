/**
 * /log-today (stashai:///log-today, and the email link once the AASA lists it):
 * a blank hand-off that sends the user to the log-entry target — the scanner
 * when they are Pro or have a free scan left, otherwise quick add. Never a
 * paywall. No visible strings: it is on screen for a beat at most.
 *
 * Signed-out and anonymous sessions are left alone, and so is an account the
 * profile says has not finished onboarding: the root route guard
 * (lib/authRoute.ts) moves them to login or onboarding. An unknown onboarding
 * status (profile read failed, nothing cached) does NOT wait: it can stay
 * unknown for the whole session and the guard never moves it, which would
 * leave this spinner with no way out.
 *
 * A cold deep link opens this as the only screen on the stack, so the hand-off
 * puts Home underneath whatever it opens: the scanner's back and post-save
 * buttons call router.back(), which does nothing with no screen below.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { resolveLogTarget } from '../lib/logEntryTarget';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';

const SCANNER_FROM_LOG = '/scan-expenses?from=log' as Href;
const HOME = '/(tabs)' as Href;

export default function LogTodayScreen() {
    const { user, hasCompletedOnboarding } = useAuth();
    const userId = user?.id ?? null;
    const isAnonymous = user?.is_anonymous === true;
    const notOnboarded = hasCompletedOnboarding === false;

    useEffect(() => {
        if (!userId || isAnonymous || notOnboarded) return;
        let alive = true;
        void resolveLogTarget(userId).then((target) => {
            // Unmounted or the session changed: never replace a screen the user moved to.
            if (!alive) return;
            try {
                // Warm: something is underneath (usually Home), so replace this
                // screen or pop back to it. Replacing with '/(tabs)' there would
                // mount a second copy of the tabs.
                const warm = router.canGoBack();
                if (target === 'scanner') {
                    if (warm) {
                        router.replace(SCANNER_FROM_LOG);
                    } else {
                        router.replace(HOME);
                        router.push(SCANNER_FROM_LOG);
                    }
                } else {
                    if (warm) router.back();
                    else router.replace(HOME);
                    requestQuickExpenseOpen();
                }
            } catch {
                // Navigator not ready: the user is still on a valid screen and can go Home.
            }
        });
        return () => {
            alive = false;
        };
    }, [userId, isAnonymous, notOnboarded]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0b1220', alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color="#10B981" />
        </View>
    );
}
