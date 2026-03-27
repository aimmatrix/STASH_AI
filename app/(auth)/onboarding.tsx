import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingFlow } from '../../components/onboarding/OnboardingFlow';
import { useAuth } from '../../context/AuthContext';

const OnboardingScreen = () => {
    const router = useRouter();
    const { setHasCompletedOnboarding } = useAuth();

    const handleComplete = () => {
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
