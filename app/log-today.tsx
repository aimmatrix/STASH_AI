/**
 * /log-today (stashai:///log-today, and the email link once the AASA lists it):
 * a blank hand-off that sends the user to the log-entry target — the scanner
 * when they are Pro or have a free scan left, otherwise quick add on Home.
 * Never a paywall. No visible strings: it is on screen for a beat at most.
 *
 * Signed-out, anonymous and not-yet-onboarded sessions are left alone; the root
 * route guard (lib/authRoute.ts) moves them to login or onboarding.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { resolveLogTarget } from '../lib/logEntryTarget';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';

export default function LogTodayScreen() {
    const { user, hasCompletedOnboarding } = useAuth();
    const userId = user?.id ?? null;
    const isAnonymous = user?.is_anonymous === true;

    useEffect(() => {
        if (!userId || isAnonymous || hasCompletedOnboarding !== true) return;
        let alive = true;
        void resolveLogTarget(userId).then((target) => {
            // Unmounted or the session changed: never replace a screen the user moved to.
            if (!alive) return;
            try {
                if (target === 'scanner') {
                    router.replace('/scan-expenses?from=log' as Href);
                } else {
                    router.replace('/(tabs)' as Href);
                    requestQuickExpenseOpen();
                }
            } catch {
                // Navigator not ready: the user is still on a valid screen and can go Home.
            }
        });
        return () => {
            alive = false;
        };
    }, [userId, isAnonymous, hasCompletedOnboarding]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0b1220', alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color="#10B981" />
        </View>
    );
}
