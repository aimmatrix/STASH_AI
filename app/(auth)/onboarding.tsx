import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import PlanOnboardingFlow from '../../components/onboarding/plan/PlanOnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { takePendingOnboardingInviteRoute } from '../../lib/inviteRedeem';
import { markWhatsNewSeen } from '../../lib/whatsNew';
import { supabase } from '../../lib/supabase';
import { seedSampleSubscriptions } from '../../lib/onboardingSeed';

const OnboardingScreen = () => {
    const router = useRouter();
    const { setHasCompletedOnboarding } = useAuth();

    const handleComplete = () => {
        // No welcome tour after the weekly-plan onboarding: the design lands the
        // student on their plan with one action, and introduces features in
        // context later. (The what's-new stamp below still applies.)
        // Brand-new users meet these features in onboarding + the welcome tour,
        // so don't greet them with "What's New" release notes for the build they
        // just installed. Stamp the current version seen now.
        void markWhatsNewSeen();
        // Resolve the post-onboarding destination BEFORE flipping onboarding
        // state, so we control the transition deterministically (no race with
        // useProtectedRoute).
        void (async () => {
            // A hand-entered goal/split invite code routes the new user straight
            // into the join/accept screen.
            let inviteRoute: string | null = null;
            try { inviteRoute = await takePendingOnboardingInviteRoute(); } catch { /* noop */ }

            // Seed clearly-flagged sample subscriptions so the billing calendar
            // isn't empty on day one and Atlas is aware of some recurring costs.
            // Balance-safe (subscriptions have no balance trigger) and auto-removed
            // on first real activity. Best-effort, fire-and-forget.
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) void seedSampleSubscriptions(user.id);
            } catch { /* best-effort */ }

            setHasCompletedOnboarding(true);
            router.replace('/(tabs)');

            if (inviteRoute) {
                router.push(inviteRoute as never);
            }
        })();
    };

    return (
        <View style={styles.container}>
            <PlanOnboardingFlow onComplete={handleComplete} />
        </View>
    );
};

export default OnboardingScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0b1220',
    },
});
