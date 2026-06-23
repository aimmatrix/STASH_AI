import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingFlow } from '../../components/onboarding/OnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { markWelcomeTourPending } from '../../lib/featureTour';
import { markWhatsNewSeen } from '../../lib/whatsNew';
import { translateUiString } from '../../lib/i18n/translationStore';

// Set by OnboardingFlow when the user taps "Ask Atlas about my plan" on the
// budget reveal (growth plan #2). Read once here to bridge straight into chat.
const ASK_ATLAS_FLAG = '@stashai:onboarding_ask_atlas';

const OnboardingScreen = () => {
    const router = useRouter();
    const { setHasCompletedOnboarding } = useAuth();

    const handleComplete = () => {
        // Arm the welcome variant of the dashboard feature tour. Fire-and-forget:
        // the dashboard's tour check runs well after this tiny write lands, and
        // the fallback (what's-new intro copy) is harmless anyway.
        void markWelcomeTourPending();
        // Brand-new users meet these features in onboarding + the welcome tour,
        // so don't greet them with "What's New" release notes for the build they
        // just installed. Stamp the current version seen now.
        void markWhatsNewSeen();
        // Resolve the Atlas-handoff flag BEFORE flipping onboarding state, so we
        // control the transition deterministically (no race with useProtectedRoute).
        AsyncStorage.getItem(ASK_ATLAS_FLAG)
            .then(async (flag) => {
                if (flag === '1') {
                    try {
                        await AsyncStorage.removeItem(ASK_ATLAS_FLAG);
                        // Suppress this week's auto weekly-recap so it doesn't pop
                        // behind the chat we're about to open.
                        const d = new Date();
                        d.setDate(d.getDate() - d.getDay());
                        await AsyncStorage.setItem('weekly_recap_shown_week', d.toISOString().slice(0, 10));
                    } catch { /* best-effort */ }
                    const seed = translateUiString(
                        'I just set up my budget — what is the single smartest move to hit my goal faster?'
                    );
                    setHasCompletedOnboarding(true);
                    router.replace('/(tabs)');
                    router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`);
                    return;
                }
                setHasCompletedOnboarding(true);
                router.replace('/(tabs)');
            })
            .catch(() => {
                setHasCompletedOnboarding(true);
                router.replace('/(tabs)');
            });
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
