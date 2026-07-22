import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingFlow } from '../../components/onboarding/OnboardingFlow';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { Analytics } from '../../lib/analytics';
import { markWelcomeTourPending } from '../../lib/featureTour';
import { takePendingOnboardingInviteRoute } from '../../lib/inviteRedeem';
import { markWhatsNewSeen } from '../../lib/whatsNew';
import { translateUiString } from '../../lib/i18n/translationStore';
import { supabase } from '../../lib/supabase';
import { seedSampleSubscriptions } from '../../lib/onboardingSeed';

// Set by OnboardingFlow when the user taps "Ask Atlas about my plan" on the
// budget reveal (growth plan #2). Read once here to bridge straight into chat.
const ASK_ATLAS_FLAG = '@stashai:onboarding_ask_atlas';

const OnboardingScreen = () => {
    const router = useRouter();
    const { user, setHasCompletedOnboarding } = useAuth();
    const { currencySymbol } = useCurrency();

    // Auth-first onboarding: every step of the flow needs a session (username
    // claim, income save, statement scan). A signed-out visitor here (stale
    // deep link, back-swipe after sign-out) has authed on this device before,
    // so send them to login — matching useProtectedRoute's returning-user
    // branch (review finding 2026-07-22).
    React.useEffect(() => {
        if (!user) router.replace('/(auth)/login');
    }, [user, router]);

    const handleComplete = () => {
        // Arm the welcome variant of the dashboard feature tour. Fire-and-forget:
        // the dashboard's tour check runs well after this tiny write lands, and
        // the fallback (what's-new intro copy) is harmless anyway.
        void markWelcomeTourPending();
        // Brand-new users meet these features in onboarding + the welcome tour,
        // so don't greet them with "What's New" release notes for the build they
        // just installed. Stamp the current version seen now.
        void markWhatsNewSeen();
        // Resolve the post-onboarding destination BEFORE flipping onboarding
        // state, so we control the transition deterministically (no race with
        // useProtectedRoute).
        void (async () => {
            // A hand-entered goal/split invite code (OnboardingFlow stashed it)
            // routes the new user straight into the join/accept screen. It takes
            // priority over the Atlas handoff so they don't lose the invite they
            // came for.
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

            // Did the user explicitly tap "Ask Atlas about my plan" on the budget
            // reveal? Read+clear the flag either way — every non-invite user now
            // lands in Atlas regardless; the flag only distinguishes the opt-in
            // cohort from the auto-routed one for activation analytics.
            let optedInToAtlas = false;
            try {
                const flag = await AsyncStorage.getItem(ASK_ATLAS_FLAG);
                if (flag === '1') {
                    optedInToAtlas = true;
                    await AsyncStorage.removeItem(ASK_ATLAS_FLAG);
                }
            } catch { /* best-effort */ }

            setHasCompletedOnboarding(true);
            router.replace('/(tabs)');

            if (inviteRoute) {
                router.push(inviteRoute as never);
                return;
            }

            // Activation aha: drop EVERY new user straight into a seeded Atlas
            // conversation instead of the dashboard. Reaching the AI is the
            // activation moment, and gating it behind an opt-in tap left
            // session-1 activation at ~8% (P0 fix 2026-06-28). The budget seed
            // fits all users — onboarding builds a budget for everyone.
            // Suppress this week's auto weekly-recap so it doesn't pop behind the
            // chat we're about to open.
            try {
                const d = new Date();
                d.setDate(d.getDate() - d.getDay());
                await AsyncStorage.setItem('weekly_recap_shown_week', d.toISOString().slice(0, 10));
            } catch { /* best-effort */ }

            // The opt-in tap already fired onboarding_ask_atlas in the flow; tag
            // the auto-routed cohort so the existing autostart→atlas_message_sent
            // funnel keeps its denominator.
            if (!optedInToAtlas) {
                try { Analytics.onboardingAtlasAutostart(); } catch { /* best-effort */ }
            }
            // Every new user now gets the affordability seed (below); tag it
            // distinctly so the autostart→affordability_check aha funnel is
            // measurable on its own.
            try { Analytics.onboardingAffordabilityAutostart(); } catch { /* best-effort */ }

            // PMF activation fix 2026-06-29: seed the AFFORDABILITY aha — the
            // anti-impulse wedge — rather than a generic budget question. A
            // concrete priced "can I afford X?" deterministically triggers the
            // affordability path (gemini-proxy Rule 5), so a new user's very
            // first moment is the differentiated verdict (Red/Amber/Green, tied
            // to their real balance + payday) plus a save-plan and cheaper
            // "Green" alternatives — not a plain text reply. The verdict reads
            // the user's real money; the alternatives come from the item query,
            // so this lands even before any spending history exists.
            const seedText = translateUiString(
                'Can I afford a £129 pair of trainers this weekend?'
            );
            // Swap the cosmetic £ for the user's own currency symbol so a non-GBP
            // user's very first affordability moment doesn't show £ against their
            // own-currency balance/verdict. The price number is what the engine
            // parses; the symbol is display only. (Latin-script translations embed
            // a literal £, so this swaps cleanly; the verdict currency itself comes
            // from the user's profile, not this string.)
            const seed = currencySymbol && currencySymbol !== '£'
                ? seedText.replace('£', currencySymbol)
                : seedText;
            router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`);
        })();
    };

    if (!user) {
        // Redirect effect above is in flight — render the canvas, not a flow
        // that would crash on its authenticated steps.
        return <View style={styles.container} />;
    }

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
