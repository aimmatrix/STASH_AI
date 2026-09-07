// components/onboarding/plan/ui/Alert.tsx
//
// The two inline notices from the design system:
//   amber — a fact the student should notice, not a mistake
//   red   — something failed, or a required field is empty
//
// Amber has no dedicated token in constants/designTokens (the ramp there is
// surface/accent/danger only), so it borrows the calendar's marker colours,
// which are exactly the design's amber pair: mark.subscription #f59e0b for
// borders and rules, mark.goal #fbbf24 for text.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { danger, mark, radius, type as typeToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';

/**
 * Red: failure text. danger.base (#ef4444) is the token, but on the plan
 * canvas (#0b1220) it measures 4.0:1 — under the 4.5:1 body-text minimum — so
 * error TEXT uses the lighter red-400 the design already draws with. The
 * container itself (danger.wash / danger.border) is straight off the tokens.
 * Defined once here; never re-typed as a literal.
 */
export const DANGER_TEXT = '#f87171';
/** Amber: attention. Border/rule weight. */
export const AMBER_LINE = mark.subscription;
/** Amber: attention. Text and glyph weight. */
export const AMBER_TEXT = mark.goal;

export interface AlertProps {
    tone: 'amber' | 'red';
    children: React.ReactNode;
}

export function Alert({ tone, children }: AlertProps) {
    return (
        <View
            style={[styles.base, tone === 'amber' ? styles.amber : styles.red]}
            accessibilityLiveRegion="polite"
        >
            {children}
        </View>
    );
}

export const alertTextStyles = StyleSheet.create({
    amber: { ...typeToken.label, color: AMBER_TEXT },
    red: { ...typeToken.label, color: DANGER_TEXT },
    /** The "Try another statement" style affordance inside a red alert. */
    redAction: { ...typeToken.label, color: '#f2f0ea', fontWeight: '600' },
    /** Bold first line of a two-line alert. */
    strong: { ...typeToken.label, fontWeight: '600' },
});

/** Convenience wrapper: a single run of text in the tone's colour. */
export function AlertText({ tone, children }: AlertProps) {
    return (
        <Alert tone={tone}>
            <Text style={tone === 'amber' ? alertTextStyles.amber : alertTextStyles.red}>
                {children}
            </Text>
        </Alert>
    );
}

const styles = StyleSheet.create({
    base: {
        flexDirection: 'column',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        borderWidth: 1,
    },
    amber: { backgroundColor: 'rgba(245,158,11,0.10)', borderColor: 'rgba(245,158,11,0.30)' },
    red: { backgroundColor: danger.wash, borderColor: danger.border },
});

export default Alert;
