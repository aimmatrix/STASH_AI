import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StudentVerificationPanel } from '../../components/StudentVerificationPanel';
import { StyleSheet, View } from 'react-native';
import { PlanOnboardingFlow } from '../../components/onboarding/plan/PlanOnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { takePendingOnboardingInviteRoute } from '../../lib/inviteRedeem';
import { markWhatsNewSeen } from '../../lib/whatsNew';

const OnboardingScreen = () => {
    const router = useRouter();
    const [verifyStudent, setVerifyStudent] = useState(false);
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

            setHasCompletedOnboarding(true);
            router.replace('/(tabs)');

            if (inviteRoute) {
                router.push(inviteRoute as never);
            }
        })();
    };

    return (
        <View style={styles.container}>
            {verifyStudent ? <SafeAreaView style={{ flex: 1 }}><StudentVerificationPanel onContinue={handleComplete} /></SafeAreaView> :
                <PlanOnboardingFlow onComplete={() => setVerifyStudent(true)} />}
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
