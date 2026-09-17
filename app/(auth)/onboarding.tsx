import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StudentVerificationPanel } from '../../components/StudentVerificationPanel';
import { StyleSheet, View } from 'react-native';
import { PlanOnboardingFlow } from '../../components/onboarding/plan/PlanOnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { redeemPendingReferral } from '../../lib/referral';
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
        setHasCompletedOnboarding(true);
        router.replace('/(tabs)');
        // A code typed on the sign-up screen (or carried by a deep link) is
        // redeemed here so the new user's 14 days land before they see the
        // dashboard. Idempotent — the app-root flush may already have done it.
        void redeemPendingReferral();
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
