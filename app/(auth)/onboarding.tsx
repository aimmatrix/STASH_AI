import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';
import { BankLinkStep } from '../../components/onboarding/BankLinkStep';
import { OfferStep, type OfferResult } from '../../components/onboarding/OfferStep';
import { ReminderStep } from '../../components/onboarding/ReminderStep';
import { UsernameStep } from '../../components/onboarding/UsernameStep';
import { PlanOnboardingFlow } from '../../components/onboarding/plan/PlanOnboardingFlow';
import { surface } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { redeemPendingReferral } from '../../lib/referral';
import { markWhatsNewSeen } from '../../lib/whatsNew';
import { BotHost } from '../../components/onboarding/plan/ui/BotHost';
import { isBotOnboardingEnabled } from '../../lib/featureFlags';
import { persistBotIdentity, readPendingBotIdentity, type BotIdentity } from '../../lib/stashBot/botIdentity';
import { usernameLine } from '../../lib/stashBot/onboardingLines';

const OnboardingScreen = () => {
    const router = useRouter();
    // The plan is saved to a real account before 'remind': the reminder step
    // sets up the daily 8:30pm reminder for the account that just finished
    // onboarding, then lands on Home. PlanOnboardingFlow also completes here
    // when the account had already finished onboarding (savePlan returned
    // false); ReminderStep finishes at once for that one, so D4 holds.
    // Right after the plan saves, a new account may add an optional public
    // username (UsernameStep); it finishes at once for everyone else.
    // Between the two sits the one-plan Pro offer (OfferStep), which also
    // finishes at once for an already-onboarded account, a Pro viewer, or
    // when there is no catalogue to sell from. After the offer comes the
    // optional bank-link invitation (BankLinkStep), which also finishes at once
    // unless bank linking is on and this Pro, online account has no bank yet.
    const [step, setStep] = useState<'plan' | 'username' | 'offer' | 'bank' | 'remind'>('plan');
    const [planSaved, setPlanSaved] = useState(false);
    const [trial, setTrial] = useState<{ days: number | null; endsAt: string | null } | null>(null);
    const { setHasCompletedOnboarding, user } = useAuth();
    // botOnboarding: the bot chosen at sign-up goes to the new account as soon as its plan
    // saves (pet created, shell painted, name kept), and keeps hosting the steps after it.
    const [bot, setBot] = useState<BotIdentity | null>(null);
    const adoptBot = async (userId: string) => {
        const chosen = await readPendingBotIdentity();
        if (!chosen) return;
        setBot(chosen);
        void persistBotIdentity(userId);
    };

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
            {step === 'plan'
                // 'home': the flow asked to land on Home now, with no optional
                // setup in between (docs/verification/onboarding-vnext). It still
                // finishes through handleComplete, so What's New, the onboarding
                // flag and the pending referral are handled exactly as below.
                ? <PlanOnboardingFlow onComplete={(saved, next) => { if (next === 'home') { handleComplete(); return; } setPlanSaved(saved); setStep('username'); if (saved && user?.id && isBotOnboardingEnabled()) void adoptBot(user.id); }} />
                // Top edge only: the step's PlanFooter pads the bottom itself
                // (Math.max(insets.bottom, 34)). BUILD_SPEC §6 W4.6 wrote all
                // edges, which would pad the home indicator twice; a single
                // bottom inset here is intended, not a regression.
                : <SafeAreaView style={{ flex: 1 }} edges={['top']}>
                    {step === 'username'
                        // Optional and public: only a NEW account without a username is
                        // asked; everyone else passes straight through to the offer.
                        ? <UsernameStep planSaved={planSaved} onFinish={() => setStep('offer')}
                            host={bot ? <BotHost colour={bot.colour} name={bot.name} line={usernameLine()} testID="username-bot" /> : undefined} />
                        : step === 'offer'
                        ? <OfferStep planSaved={planSaved} onFinish={(result: OfferResult | null) => {
                            setTrial(result && result.trialDays ? { days: result.trialDays, endsAt: result.endsAt } : null);
                            setStep('bank');
                        }} />
                        : step === 'bank'
                        ? <BankLinkStep planSaved={planSaved} onFinish={() => setStep('remind')} />
                        : <ReminderStep planSaved={planSaved} trial={trial} onFinish={handleComplete} botName={bot?.name ?? null} />}
                </SafeAreaView>}
        </View>
    );
};

export default OnboardingScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.flow,
    },
});
