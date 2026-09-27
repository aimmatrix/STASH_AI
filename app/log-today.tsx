/**
 * /log-today (stashai:///log-today, and the email link once the AASA lists it):
 * a blank hand-off to the balance check-in ("What's in your account now?").
 * Never a paywall. No visible strings: it is on screen for a beat at most.
 *
 * Signed-out and anonymous sessions are left alone, and so is an account the
 * profile says has not finished onboarding: the root route guard
 * (lib/authRoute.ts) moves them to login or onboarding. An unknown onboarding
 * status (profile read failed, nothing cached) does NOT wait: it can stay
 * unknown for the whole session and the guard never moves it, which would
 * leave this spinner with no way out.
 *
 * It goes through Home first with `dismissTo`: it pops back to the tabs
 * already in the stack (a warm link), or replaces this screen with them (a
 * cold link, where this is the only screen). `replace('/(tabs)')` on a warm
 * link would mount a SECOND copy of the tabs, and two mounted copies kill
 * realtime (supabase.channel dedupes by topic). The check-in is root-mounted,
 * so it opens over whatever Home shows.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { requestBalanceCheckInOpen } from '../lib/balanceCheckInEvents';

const HOME = '/(tabs)' as Href;

export default function LogTodayScreen() {
    const { user, hasCompletedOnboarding } = useAuth();
    const userId = user?.id ?? null;
    const isAnonymous = user?.is_anonymous === true;
    const notOnboarded = hasCompletedOnboarding === false;

    useEffect(() => {
        if (!userId || isAnonymous || notOnboarded) return;
        try {
            router.dismissTo(HOME);
        } catch {
            // Navigator not ready: the user is still on a valid screen and can go Home.
        }
        requestBalanceCheckInOpen('link');
    }, [userId, isAnonymous, notOnboarded]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0b1220', alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color="#10B981" />
        </View>
    );
}
