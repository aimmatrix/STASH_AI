// Shared chrome for the auth screens (signup / login / verify email / password
// reset), built to the "Onboarding Batch 1 — Entry & System" specimen sheet.
//
// Source: claude.ai/design project 88d01997-aa9e-421b-b7f2-c27ae84b2782,
// file "Onboarding Batch 1 - Entry & System.dc.html".
//
// The three primitives here are the ones the specimen sheet actually
// standardises: a 52pt field with a leading icon, a 52pt primary button, and a
// 40pt icon button. Everything else on those screens is one-off layout and
// lives in the screen file.

import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { TextInput, type AppTextInputProps } from '../TextInput';
import { accent, border, metric, radius, status, surface, text, type as typeScale } from '../../constants/designTokens';

// ─── Field ───────────────────────────────────────────────────────────────────

export type AuthFieldProps = Omit<AppTextInputProps, 'style'> & {
    label: string;
    icon: LucideIcon;
    /** Rendered at the trailing edge — the eye toggle, or a validity check. */
    accessory?: React.ReactNode;
    /** Red border + red helper text. Takes precedence over `helper`. */
    error?: string | null;
    /** Muted line under the field ("10 characters — strong enough."). */
    helper?: string | null;
};

/**
 * 52pt input, r14, leading 18pt icon at a 10pt gap.
 *
 * Focus is drawn with the accent hairline plus the cooler `panel` fill rather
 * than a glow: the border alone is too quiet on a navy field, and a glow would
 * be the only shadow in the whole flow.
 */
export const AuthField = React.forwardRef<React.ComponentRef<typeof TextInput>, AuthFieldProps>(
    function AuthField({ label, icon: Icon, accessory, error, helper, onFocus, onBlur, ...props }, ref) {
        const [focused, setFocused] = useState(false);
        const iconColor = error ? status.error : focused ? accent.light : text.muted;

        return (
            <View style={styles.fieldBlock}>
                <Text style={[styles.fieldLabel, focused && styles.fieldLabelFocused]}>{label}</Text>
                <View
                    style={[
                        styles.field,
                        focused && styles.fieldFocused,
                        !!error && styles.fieldError,
                    ]}
                >
                    <Icon size={18} color={iconColor} strokeWidth={1.5} />
                    <TextInput
                        ref={ref}
                        style={styles.fieldInput}
                        placeholderTextColor={text.muted}
                        selectionColor={accent.light}
                        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
                        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
                        {...props}
                    />
                    {accessory}
                </View>
                {error ? (
                    <Text style={styles.fieldError_text}>{error}</Text>
                ) : helper ? (
                    <Text style={styles.fieldHelper}>{helper}</Text>
                ) : null}
            </View>
        );
    },
);

// ─── Primary button ──────────────────────────────────────────────────────────

export type AuthButtonProps = {
    label: string;
    onPress: () => void;
    loading?: boolean;
    disabled?: boolean;
    /** Grey fill + light label. Used for "the fallback isn't the point" actions. */
    variant?: 'primary' | 'secondary';
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
};

/** 52pt, r14, 16/600 label. Disabled drops to the inert grey fill, not opacity. */
export function AuthButton({
    label, onPress, loading = false, disabled = false, variant = 'primary', accessibilityLabel, style,
}: AuthButtonProps) {
    const inert = disabled || loading;
    const secondary = variant === 'secondary';
    return (
        <Pressable
            style={({ pressed }) => [
                styles.button,
                secondary ? styles.buttonSecondary : styles.buttonPrimary,
                !secondary && pressed && !inert && styles.buttonPressed,
                inert && !secondary && styles.buttonDisabled,
                style,
            ]}
            onPress={onPress}
            disabled={inert}
            accessible
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled: inert, busy: loading }}
        >
            {loading ? <ActivityIndicator color={secondary ? text.primary : accent.on} /> : (
                <Text
                    style={[
                        styles.buttonLabel,
                        secondary && styles.buttonLabelSecondary,
                        disabled && !secondary && styles.buttonLabelDisabled,
                    ]}
                >
                    {label}
                </Text>
            )}
        </Pressable>
    );
}

// ─── Back button ─────────────────────────────────────────────────────────────

/** 40×40 r14 icon button. hitSlop 2 brings the touch target to the 44pt minimum. */
export function AuthBackButton({ onPress, label = 'Go back' }: { onPress: () => void; label?: string }) {
    return (
        <Pressable
            style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
            onPress={onPress}
            hitSlop={2}
            accessible
            accessibilityRole="button"
            accessibilityLabel={label}
        >
            <ChevronLeft size={20} color={text.primary} strokeWidth={1.5} />
        </Pressable>
    );
}

// ─── "or" divider ────────────────────────────────────────────────────────────

export function AuthDivider() {
    return (
        <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
        </View>
    );
}

// ─── Inline error banner ─────────────────────────────────────────────────────

/** Form-level failures (bad credentials, network). Field-level errors use `AuthField`. */
export function AuthError({ message }: { message?: string | null }) {
    if (!message) return null;
    return (
        <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{message}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    fieldBlock: {
        gap: 8,
    },
    fieldLabel: {
        ...typeScale.label,
        fontSize: 12,
        color: text.secondary,
    },
    fieldLabelFocused: {
        color: text.primary,
    },
    field: {
        height: metric.control,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 16,
    },
    fieldFocused: {
        backgroundColor: surface.panel,
        borderColor: border.accent,
    },
    fieldError: {
        borderColor: status.error,
    },
    fieldInput: {
        flex: 1,
        // A typed value is 16/500 per the specimen. lineHeight is deliberately
        // omitted: on a single-line RN input it clips descenders, and the row
        // height already comes from the 52pt wrapper.
        fontSize: typeScale.row.fontSize,
        fontWeight: typeScale.row.fontWeight,
        color: text.primary,
        padding: 0,
    },
    fieldHelper: {
        ...typeScale.meta,
        color: text.muted,
    },
    fieldError_text: {
        ...typeScale.label,
        color: status.error,
    },
    button: {
        height: metric.control,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 10,
    },
    buttonPrimary: {
        backgroundColor: accent.base,
    },
    buttonPressed: {
        backgroundColor: accent.pressed,
    },
    buttonDisabled: {
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    buttonSecondary: {
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    buttonLabel: {
        ...typeScale.button,
        color: accent.on,
    },
    buttonLabelSecondary: {
        color: text.primary,
    },
    buttonLabelDisabled: {
        color: text.muted,
    },
    iconButton: {
        width: metric.iconButton,
        height: metric.iconButton,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconButtonPressed: {
        opacity: 0.7,
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: border.divider,
    },
    dividerText: {
        fontSize: 12,
        color: text.muted,
    },
    errorBanner: {
        borderRadius: radius.control,
        backgroundColor: 'rgba(239,68,68,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(239,68,68,0.35)',
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    errorBannerText: {
        ...typeScale.label,
        color: status.error,
    },
});
