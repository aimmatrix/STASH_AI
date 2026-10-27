// components/onboarding/NameStep.tsx
//
// "What should we call you?", right after a NEW vNext account's plan saves and
// before the username step (owner's sim check, 27 Oct 2026: sign-up never asked
// for a name). vNext dropped the name field from Save (askName: false) to keep
// signing in the only task there; this is the "later" it was waiting for.
//
// The name is private and optional: it is what Stash calls the person
// (profiles.nickname via set_nickname, lib/preferredName.ts), never the public
// username, so the two steps stay separate. Saving parks the name on the phone
// first and writes it in the background (lib/preferredNameSync), so an offline
// or slow save never holds the person here. The step finishes at once, without
// rendering, for an account that was already onboarded or already has a name.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { text as textToken } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { checkPreferredName } from '../../lib/preferredName';
import { savePreferredNameAfterSignup } from '../../lib/preferredNameSync';
import { Text } from '../Text';
import { FOOTER_BOTTOM, PlanButton } from './plan/ui/PlanFooter';
import { planStyles as p } from './plan/ui/planStyles';
import { useKeyboardUp } from './plan/ui/useKeyboardUp';

export interface NameStepProps {
    /** savePlan's answer: false = the account was already onboarded. */
    planSaved: boolean;
    /** The name that was saved, or null when the person chose "Not now". */
    onFinish(name: string | null): void;
    /** botOnboarding: Stash Bot and its line, above the heading. Undefined = no bot. */
    host?: React.ReactNode;
}

function markStep(step: 'name' | 'name_skipped') {
    try { Analytics.onboardingStepCompleted(step); } catch { /* analytics never blocks sign-up */ }
}

export function NameStep({ planSaved, onFinish, host }: NameStepProps) {
    const { nickname, refreshProfile, user } = useAuth();
    const insets = useSafeAreaInsets();
    // Stash Bot steps aside while the keyboard is up, so the field and the line under it
    // stay above the buttons (sim check, 27 Oct 2026).
    const keyboardUp = useKeyboardUp();

    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const finished = useRef(false);
    const finish = useCallback((name: string | null) => {
        if (finished.current) return;
        finished.current = true;
        onFinishRef.current(name);
    }, []);

    const shouldAsk = planSaved && !nickname?.trim() && !!user?.id;
    useEffect(() => {
        if (!shouldAsk) finish(null);
    }, [shouldAsk, finish]);

    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const check = checkPreferredName(value);
    const canSave = check.ok && check.value !== '';

    const onSave = useCallback(async () => {
        const result = checkPreferredName(value);
        if (!result.ok) {
            setError(result.reason === 'too_short' ? 'Use at least 2 characters, or leave it blank.' : 'Use 30 characters or fewer.');
            return;
        }
        if (!result.value || !user?.id) return;
        await savePreferredNameAfterSignup(user.id, result.value, () => { void refreshProfile(); });
        markStep('name');
        finish(result.value);
    }, [value, user?.id, refreshProfile, finish]);

    const onNotNow = useCallback(() => {
        markStep('name_skipped');
        finish(null);
    }, [finish]);

    if (!shouldAsk) return null;

    return (
        <KeyboardAvoidingView style={p.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView
                style={p.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {keyboardUp ? null : host}
                <Text style={p.h1} accessibilityRole="header">What should we call you?</Text>

                <View style={[p.field, p.fieldTall, error ? p.fieldError : null]}>
                    <TextInput
                        style={[p.fieldInput, p.fieldText]}
                        value={value}
                        onChangeText={(next: string) => { setValue(next); setError(null); }}
                        autoCapitalize="words"
                        autoCorrect={false}
                        textContentType="nickname"
                        autoComplete="name-given"
                        returnKeyType="done"
                        maxLength={60}
                        placeholderTextColor={textToken.muted}
                        onSubmitEditing={() => { if (canSave) void onSave(); }}
                        accessibilityLabel={translateUiString('What should we call you?')}
                        testID="name-step-input"
                    />
                </View>
                <View accessibilityLiveRegion="polite">
                    <Text style={error ? p.labelDanger : p.label}>{error ?? 'Optional. Friends see this name too.'}</Text>
                </View>
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, FOOTER_BOTTOM) }]}>
                <PlanButton title="Save my name" off={!canSave} onPress={() => { void onSave(); }} />
                <PlanButton title="Not now" variant="quiet" onPress={onNotNow} />
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    // flexGrow, never flex:1: a flex:1 contentContainer kills scrolling.
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 20,
        paddingBottom: 16,
        gap: 16,
    },
    footer: {
        paddingHorizontal: 24,
        paddingTop: 12,
        gap: 4,
    },
});
