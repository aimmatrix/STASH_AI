import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingFlow } from '../../components/onboarding/OnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { markWelcomeTourPending } from '../../lib/featureTour';

const OnboardingScreen = () => {
    const router = useRouter();
    const { setHasCompletedOnboarding } = useAuth();

    const handleComplete = () => {
        // Arm the welcome variant of the dashboard feature tour. Fire-and-forget:
        // the dashboard's tour check runs well after this tiny write lands, and
        // the fallback (what's-new intro copy) is harmless anyway.
        void markWelcomeTourPending();
        setHasCompletedOnboarding(true);
        // router.replace won't be strictly necessary since useProtectedRoute manages it,
        // but it doesn't hurt and forces the transition instantly before context fully rerenders.
        router.replace('/(tabs)');
    };

    return (
        <View style={styles.container}>
            <OnboardingFlow onComplete={handleComplete} />
        </View>
    );
};

export default OnboardingScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
});
