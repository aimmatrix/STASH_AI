// components/onboarding/plan/ui/DevFlowPicker.tsx
//
// Development builds only: pick which onboarding a NEW draft starts on (vNext
// candidate, swipe v3, Questions), so the flows can be compared side by side
// on a simulator. Outside __DEV__ it renders nothing, so it can never reach a
// store build. Choosing starts a fresh draft on purpose — it is a test
// control, never something a user sees. Not translated, on purpose.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, border, text as textToken } from '../../../../constants/designTokens';
import type { OnboardingFlowChoice } from '../../../../lib/plan/onboardingFlow';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';

const OPTIONS: { id: OnboardingFlowChoice; label: string }[] = [
    { id: 'vnext', label: 'New' },
    { id: 'swipe', label: 'Swipe' },
    { id: 'questions', label: 'Questions' },
];

export function DevFlowPicker({ current, onPick, onPreview }: {
    current: OnboardingFlowChoice;
    onPick: (choice: OnboardingFlowChoice) => void;
    /** Opens the signed-in vNext states with synthetic data (ui/DevVNextPreview). */
    onPreview?: () => void;
}) {
    if (!__DEV__) return null;
    return (
        <View style={styles.row} testID="dev-flow-picker">
            <Text style={styles.label} translate={false}>Dev flow</Text>
            {OPTIONS.map((option) => (
                <Pressable
                    key={option.id}
                    onPress={() => onPick(option.id)}
                    style={[styles.chip, current === option.id && styles.chipOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: current === option.id }}
                    accessibilityLabel={`Dev flow ${option.label}`}
                    testID={`dev-flow-${option.id}`}
                >
                    <Text style={[styles.text, current === option.id && styles.textOn]} translate={false}>{option.label}</Text>
                </Pressable>
            ))}
            {onPreview ? (
                <Pressable onPress={onPreview} style={styles.chip} accessibilityRole="button" accessibilityLabel="Dev preview of signed-in states" testID="dev-flow-preview">
                    <Text style={styles.text} translate={false}>Preview</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap', paddingBottom: 4 },
    label: { fontSize: 11, color: textToken.muted },
    chip: { minHeight: 32, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: border.hairline, justifyContent: 'center' },
    chipOn: { borderColor: accent.base },
    text: { fontSize: 12, color: textToken.secondary },
    textOn: { color: accent.light },
});

export default DevFlowPicker;
