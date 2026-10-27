// components/onboarding/plan/ui/PlanFooter.tsx
//
// The fixed footer every screen ends with, plus the four button weights the
// design uses. Content above it scrolls; the primary action never does.
//
// The design specifies 34px of bottom padding (the iPhone home indicator). We
// take the larger of the real safe-area inset and 34 so the footer is right on
// a notched phone and on the SE 375 × 667 target alike.

import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    accent,
    border,
    control,
    radius,
    surface,
    text as textToken,
    type as typeToken,
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { KeyboardDone } from './KeyboardDone';
import { FIELD_GAP, FIELD_INSET } from './planStyles';

/** Design's bottom inset for the home indicator. */
export const FOOTER_BOTTOM = 34;

export interface PlanFooterProps {
    children: React.ReactNode;
    /** Collapse to 12px when the keyboard is up and the pad owns the bottom. */
    compact?: boolean;
    /**
     * The "Done" row over the buttons while a keyboard is up. Screens whose keyboards all have
     * their own return key (email and password) turn it off: there it is a stray word between
     * the fields and the button.
     */
    keyboardDone?: boolean;
}

export function PlanFooter({ children, compact = false, keyboardDone = true }: PlanFooterProps) {
    const insets = useSafeAreaInsets();
    const bottom = compact ? 12 : Math.max(insets.bottom, FOOTER_BOTTOM);
    return <View style={[styles.footer, { paddingBottom: bottom }]}>{keyboardDone ? <KeyboardDone /> : null}{children}</View>;
}

/* ------------------------------------------------------------------ button */

export type PlanButtonVariant = 'primary' | 'secondary' | 'grey' | 'quiet';

export interface PlanButtonProps {
    title: string;
    onPress: () => void;
    variant?: PlanButtonVariant;
    /** Dimmed AND inert. For an action that genuinely cannot run yet. */
    disabled?: boolean;
    /**
     * Dimmed but still pressable — the design's `.off` for a precondition the
     * press itself should explain. `disabled` on a form's submit is a dead tap:
     * the handler never runs, so the "here is what's missing" branch behind it
     * can never run either, and the user is left with a grey button and no
     * reason. Prefer `off` wherever a refusal has something to say.
     */
    off?: boolean;
    /** Leading glyph (a plus, a provider mark). */
    icon?: React.ReactNode;
    /** Trailing glyph (a chevron on the "Help me add it up" row). */
    trailing?: React.ReactNode;
    /** Left-aligns the label and lets a trailing node sit hard right. */
    spread?: boolean;
    style?: StyleProp<ViewStyle>;
    textStyle?: StyleProp<ViewStyle>;
    /** The label is already translated and interpolated (e.g. "Add 3 payments"). */
    rawTitle?: boolean;
    accessibilityLabel?: string;
    /** Optional large-text bound for compact form actions; scaling stays enabled. */
    labelMaxFontSizeMultiplier?: number;
}

export function PlanButton({
    title,
    onPress,
    variant = 'primary',
    disabled = false,
    off = false,
    icon,
    trailing,
    spread = false,
    style,
    rawTitle = false,
    accessibilityLabel,
    labelMaxFontSizeMultiplier,
}: PlanButtonProps) {
    return (
        <Pressable
            // Pressed = a touch dimmer and a hair smaller, so the button feels like a key rather than a
            // blanket 70% dim. A button that is off or disabled keeps its resting look (it only explains).
            style={({ pressed }) => [
                styles.button,
                variantStyles[variant],
                spread && styles.buttonSpread,
                (disabled || off) && styles.buttonOff,
                pressed && !disabled && !off && styles.buttonPressed,
                style,
            ]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? (rawTitle ? title : translateUiString(title))}
            accessibilityState={{ disabled }}
        >
            {spread ? (
                <View style={styles.spreadLead}>
                    {icon}
                    <Text maxFontSizeMultiplier={labelMaxFontSizeMultiplier} style={[styles.label, labelStyles[variant]]} translate={!rawTitle}>
                        {title}
                    </Text>
                </View>
            ) : (
                <>
                    {icon}
                    <Text maxFontSizeMultiplier={labelMaxFontSizeMultiplier} style={[styles.label, labelStyles[variant]]} translate={!rawTitle}>
                        {title}
                    </Text>
                </>
            )}
            {trailing}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    footer: {
        flexDirection: 'column',
        gap: 6,
        paddingTop: 12,
        paddingHorizontal: 24,
    },
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        width: '100%',
        minHeight: control.height,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    // Same grid as the fields: the label starts 16px in, border included.
    buttonSpread: { justifyContent: 'space-between', paddingHorizontal: FIELD_INSET - 1 },
    spreadLead: { flexDirection: 'row', alignItems: 'center', gap: FIELD_GAP },
    buttonOff: { opacity: 0.45 },
    // Never on a wrapper that can contain a TextInput (the iOS Fabric keyboard-drop class); a button cannot.
    buttonPressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
    label: { ...typeToken.button, flexShrink: 1, textAlign: 'center' },
});

const variantStyles = StyleSheet.create({
    primary: { backgroundColor: accent.base },
    secondary: { backgroundColor: accent.wash, borderColor: border.accentStrong },
    grey: { backgroundColor: surface.subtle, borderColor: border.hairline },
    quiet: { backgroundColor: 'transparent', minHeight: 44 },
});

const labelStyles = StyleSheet.create({
    primary: { color: accent.onAccent },
    secondary: { color: accent.light },
    grey: { color: textToken.primary },
    quiet: { color: textToken.secondary, fontWeight: '500' },
});

export default PlanFooter;
